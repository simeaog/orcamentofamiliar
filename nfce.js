// ==================== MÓDULO PWA, ATALHOS (?quick=...) & NFC-e (SEFAZ-PR) ====================
let pendingQuickAction = null;
let nfceQrScanner = null;
let nfceTorchOn = false;
let nfceScanLocked = false;
let nfceCtx = null;
let nfceSelectedPay = 'DB';

// Cache de sessão para expansão instantânea dos itens no Extrato
const nfceItemsCache = new Map();
const expandedNfceTxs = new Set();

function captureQuickActionOnBoot() {
  const params = new URLSearchParams(window.location.search);
  const q = (params.get('quick') || '').toLowerCase();
  if (q === 'scan' || q === 'launch') {
    pendingQuickAction = q;
    const banner = document.getElementById('pin-quick-banner');
    const txt = document.getElementById('pin-quick-banner-text');
    if (banner && txt) {
      txt.textContent = q === 'scan'
        ? 'Após o PIN, a câmera abrirá para ler o cupom.'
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
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function cleanDigits(s) {
  return String(s || '').replace(/\D/g, '');
}

// ==================== SCANNER DE QR CODE ====================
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
  if (status) status.textContent = 'Aponte a câmera para o QR Code do cupom fiscal (SEFAZ-PR).';
  document.getElementById('modal-nfce-scanner').classList.remove('hidden');
  lucide.createIcons();

  if (typeof Html5Qrcode === 'undefined') {
    if (status) status.textContent = 'Leitor de câmera indisponível offline. Cole o link abaixo ou envie uma foto.';
    return;
  }

  await stopNfceCamera();
  try {
    nfceQrScanner = new Html5Qrcode('nfce-scanner-viewport');
    await nfceQrScanner.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 220, height: 220 } },
      decodedText => handleNfceQrDecoded(decodedText),
      () => {}
    );
    try {
      const caps = nfceQrScanner.getRunningTrackCapabilities && nfceQrScanner.getRunningTrackCapabilities();
      if (caps && caps.torch) {
        document.getElementById('nfce-torch-btn').classList.remove('hidden');
      }
    } catch {}
  } catch {
    if (status) {
      status.textContent = 'Não foi possível abrir a câmera (verifique permissão HTTPS). Você pode tirar uma foto ou colar a URL.';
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
  const url = String(text || '').trim();
  if (!/^https?:\/\//i.test(url)) {
    const status = document.getElementById('nfce-scanner-status');
    if (status) status.textContent = 'QR lido não é uma URL de NFC-e. Tente novamente.';
    return;
  }
  nfceScanLocked = true;
  if (navigator.vibrate) navigator.vibrate(60);
  await closeNfceScanner();
  await fetchAndReviewNfce(url);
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
  if (status) status.textContent = 'Lendo QR Code da foto...';
  try {
    await stopNfceCamera();
    const temp = new Html5Qrcode('nfce-scanner-viewport');
    const decoded = await temp.scanFile(file, true);
    try { await temp.clear(); } catch {}
    await handleNfceQrDecoded(decoded);
  } catch {
    if (status) status.textContent = 'Nenhum QR Code encontrado na foto. Tente aproximar e melhorar a iluminação.';
    showToast('QR Code não reconhecido na imagem.', 'error');
  }
}

async function submitManualNfceUrl() {
  const url = (document.getElementById('nfce-manual-url').value || '').trim();
  if (!/^https?:\/\//i.test(url)) {
    showToast('Cole uma URL válida começando com http:// ou https://', 'error');
    return;
  }
  await closeNfceScanner();
  await fetchAndReviewNfce(url);
}

function extractKeyLocally(url) {
  const s = String(url || '');
  const pm = s.match(/[?&]p=([^&]+)/i);
  if (pm && pm[1]) {
    let dec = pm[1];
    try { dec = decodeURIComponent(pm[1]); } catch {}
    const k = dec.split('|')[0].replace(/\D/g, '');
    if (k.length === 44) return k;
  }
  const d = s.replace(/\D/g, '').match(/(\d{44})/);
  return d ? d[1] : '';
}

async function fetchAndReviewNfce(qrUrl) {
  if (!appState.scriptUrl) {
    openNfceReviewModal({
      ok: false,
      sourceUrl: qrUrl,
      accessKey: extractKeyLocally(qrUrl),
      error: 'Google Sheets não configurado. Conecte em Configurações para consultar a SEFAZ automaticamente, ou preencha os dados abaixo.'
    });
    return;
  }
  showToast('Consultando SEFAZ-PR...', 'info');
  try {
    const res = await fetch(`${appState.scriptUrl}?action=nfce&url=${encodeURIComponent(qrUrl)}`);
    const data = await res.json();
    openNfceReviewModal(data && typeof data === 'object'
      ? { ...data, sourceUrl: data.sourceUrl || qrUrl }
      : { ok: false, sourceUrl: qrUrl, accessKey: extractKeyLocally(qrUrl), error: 'Resposta inválida do servidor.' });
  } catch (err) {
    openNfceReviewModal({
      ok: false,
      sourceUrl: qrUrl,
      accessKey: extractKeyLocally(qrUrl),
      error: `Falha ao consultar a SEFAZ-PR: ${err.message || err}`
    });
  }
}

// ==================== MODAL DE REVISÃO & MEMÓRIA POR CNPJ ====================
function populateNfceSubcategories(selectedCode) {
  const grp = document.getElementById('nfce-group').value;
  const g = appState.categories.find(c => c.group === grp);
  const subSel = document.getElementById('nfce-sub');
  subSel.innerHTML = g
    ? g.items.map(i => `<option value="${escapeHtml(i.code)}|${escapeHtml(i.name)}">${escapeHtml(i.code)} — ${escapeHtml(i.name)}</option>`).join('')
    : '';
  if (selectedCode) {
    const opt = Array.from(subSel.options).find(o => o.value.startsWith(selectedCode + '|'));
    if (opt) subSel.value = opt.value;
  }
}

function openNfceReviewModal(data) {
  const items = Array.isArray(data.items) ? data.items : [];
  nfceCtx = {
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

  // Aviso de erro/fallback
  const warnEl = document.getElementById('nfce-review-warn');
  if (!data.ok || data.error) {
    warnEl.textContent = data.error || 'Não foi possível ler todos os dados. Confira e complete manualmente.';
    warnEl.classList.remove('hidden');
  } else {
    warnEl.classList.add('hidden');
  }

  // Alerta de duplicata pela chave de 44 dígitos
  const dupEl = document.getElementById('nfce-review-dup');
  const dupTx = nfceCtx.accessKey.length === 44
    ? (appState.transactions || []).find(t => t.nfceKey === nfceCtx.accessKey)
    : null;
  if (dupTx) {
    dupEl.textContent = `Atenção: este cupom já foi lançado em ${dupTx.purchaseDate || dupTx.date} (${formatBRL(dupTx.amount)} — ${dupTx.description}).`;
    dupEl.classList.remove('hidden');
  } else {
    dupEl.classList.add('hidden');
  }

  // Subtítulo CNPJ • NFC-e • N item(ns)
  const parts = [];
  if (nfceCtx.cnpj) parts.push(`CNPJ ${nfceCtx.cnpj}`);
  if (nfceCtx.number) parts.push(`NFC-e ${nfceCtx.number}`);
  if (nfceCtx.itemsCount > 0) parts.push(`${nfceCtx.itemsCount} item(ns)`);
  document.getElementById('nfce-review-meta').textContent = parts.join(' • ');

  // Valor / Data / Estabelecimento
  document.getElementById('nfce-amount').value = Number(data.totalValue || 0) > 0 ? Number(data.totalValue).toFixed(2) : '';
  document.getElementById('nfce-date').value = data.issueDate || getTodayStr();
  document.getElementById('nfce-desc').value = nfceCtx.emitterName || '';

  // Memória por CNPJ
  const mem = nfceCtx.cnpjDigits && appState.nfceMemory ? appState.nfceMemory[nfceCtx.cnpjDigits] : null;
  const grpSel = document.getElementById('nfce-group');
  const expGroups = appState.categories.filter(c => c.type === 'expense');
  grpSel.innerHTML = expGroups.map(g => `<option value="${escapeHtml(g.group)}">${escapeHtml(g.group)}</option>`).join('');
  if (mem && expGroups.some(g => g.group === mem.group)) {
    grpSel.value = mem.group;
  } else if (expGroups.some(g => g.group === 'Alimentação')) {
    grpSel.value = 'Alimentação';
  }
  populateNfceSubcategories(mem ? mem.code : '');

  // Cartões
  const cardSel = document.getElementById('nfce-card-select');
  if (appState.cards.length) {
    cardSel.innerHTML = appState.cards.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (Venc. ${c.dueDay})</option>`).join('');
    if (mem && mem.cardId && appState.cards.some(c => c.id === mem.cardId)) cardSel.value = mem.cardId;
  } else {
    cardSel.innerHTML = '<option value="">Nenhum cartão cadastrado</option>';
  }

  // Dica do pagamento lido no cupom
  const hintEl = document.getElementById('nfce-pay-hint');
  if (nfceCtx.paymentText) {
    hintEl.textContent = `No cupom consta: "${nfceCtx.paymentText}"`;
    hintEl.classList.remove('hidden');
  } else {
    hintEl.classList.add('hidden');
  }

  const initialPay = (mem && mem.payment) || data.suggestedPaymentCode || 'DB';
  document.getElementById('nfce-installments').value = '2';
  selectNfcePay(initialPay);

  // Checkbox lembrar CNPJ
  document.getElementById('nfce-remember-wrap').classList.toggle('hidden', !nfceCtx.cnpjDigits);
  document.getElementById('nfce-remember-cnpj').checked = true;

  // Prévia dos itens extraídos
  const itemsWrap = document.getElementById('nfce-items-preview-wrap');
  if (items.length > 0) {
    itemsWrap.classList.remove('hidden');
    document.getElementById('nfce-save-items-chk').checked = Boolean(appState.scriptUrl);
    document.getElementById('nfce-save-items-label').textContent =
      `Salvar ${items.length} item(ns) na aba Itens_NFCe da planilha`;
    document.getElementById('nfce-items-summary-label').textContent =
      `Ver ${items.length} item(ns) lido(s) do cupom ▾`;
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
          <div class="font-bold text-slate-900 shrink-0">${formatBRL(it.totalPrice)}</div>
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
  nfceSelectedPay = code;
  document.querySelectorAll('.nfce-pay-btn').forEach(btn => {
    const active = btn.dataset.pay === code;
    btn.className = active
      ? 'nfce-pay-btn py-2 px-1 rounded-xl border border-brand-600 bg-brand-600 text-white text-[11px] font-bold shadow-xs transition-all'
      : 'nfce-pay-btn py-2 px-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-bold transition-all';
  });
  const isCard = code === 'CC' || code === 'PC';
  document.getElementById('nfce-card-wrap').classList.toggle('hidden', !isCard);
  document.getElementById('nfce-inst-wrap').classList.toggle('hidden', code !== 'PC');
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
  const shouldSaveItems = Boolean(saveItemsChk && saveItemsChk.checked && nfceCtx && nfceCtx.items.length > 0 && appState.scriptUrl);

  if (!amount || amount <= 0) return showToast('Informe um valor válido.', 'error');

  const nfceMetaFields = nfceCtx ? {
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
      ? Math.max(2, Math.min(24, parseInt(document.getElementById('nfce-installments').value || '2', 10)))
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
        id,
        date: dt,
        dueDay: card.dueDay,
        purchaseDate: pDate,
        userId: currentUser.id,
        userName: currentUser.name,
        type: 'expense',
        code, group, subgroup,
        payment: totalInst > 1 ? 'PC' : 'CC',
        cardId: card.id,
        amount: Number((cents / 100).toFixed(2)),
        installmentCurrent: p,
        installmentTotal: totalInst,
        description: desc,
        seriesId,
        status: 'confirmed',
        paid: false,
        paidAmount: 0,
        ...nfceMetaFields
      });
    }
  } else {
    primaryTxId = `tx_nfce_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    appState.transactions.unshift({
      id: primaryTxId,
      date: pDate,
      dueDay: parseInt(pDate.slice(8, 10), 10) || 1,
      purchaseDate: pDate,
      userId: currentUser.id,
      userName: currentUser.name,
      type: 'expense',
      code, group, subgroup,
      payment: nfceSelectedPay,
      amount: Number(amount.toFixed(2)),
      description: desc,
      isRecurring: false,
      seriesId: null,
      postMode: 'auto',
      status: 'confirmed',
      ...nfceMetaFields
    });
  }

  // Salva preferência de categoria/pagamento para este CNPJ
  if (nfceCtx && nfceCtx.cnpjDigits && document.getElementById('nfce-remember-cnpj').checked) {
    if (!appState.nfceMemory || typeof appState.nfceMemory !== 'object') appState.nfceMemory = {};
    appState.nfceMemory[nfceCtx.cnpjDigits] = {
      group,
      code,
      payment: nfceSelectedPay,
      cardId: isCard ? document.getElementById('nfce-card-select').value : ''
    };
  }

  saveState(true);
  closeNfceReviewModal();

  if (shouldSaveItems) {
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
          group,
          subgroup,
          userName: currentUser.name,
          items: nfceCtx.items
        })
      });
      const itemJson = await itemRes.json();
      if (itemJson.ok) {
        const cacheKey = nfceCtx.accessKey || primaryTxId;
        nfceItemsCache.set(cacheKey, nfceCtx.items);
        showToast(`Cupom salvo + ${itemJson.saved} item(ns) em Itens_NFCe!`);
      } else {
        showToast(`Cupom salvo, mas itens falharam: ${itemJson.error || 'erro'}`, 'error');
      }
    } catch {
      showToast('Cupom salvo! Não foi possível gravar os itens em Itens_NFCe agora.', 'info');
    }
  } else {
    showToast('Cupom fiscal salvo!');
  }

  if (activeTab === 'dashboard') renderDashboard();
  if (activeTab === 'statement') renderStatement();
  updateNotifBadge();
}

// ==================== LIMPEZA REMOTA AO EXCLUIR ====================
async function maybeDeleteRemoteNfceItems(tx) {
  if (!appState.scriptUrl || !tx) return;
  if (tx.nfceKey && (appState.transactions || []).some(t => t.nfceKey === tx.nfceKey)) return;
  const cacheKey = tx.nfceKey || tx.id;
  nfceItemsCache.delete(cacheKey);
  expandedNfceTxs.delete(tx.id);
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
  if (!appState.scriptUrl || !Array.isArray(removedList) || !removedList.length) return;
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
  if (!accessKeys.length && !txIds.length) return;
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

  const rowsHtml = cached.map(it => {
    const qtyStr = Number(it.qty || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
    return `
      <tr class="border-t border-slate-100 text-[11px]">
        <td class="py-1.5 pr-2 text-slate-800">
          <div class="font-semibold leading-tight">${escapeHtml(it.name)}</div>
          ${it.code ? `<span class="text-[9px] text-slate-400">Cód. ${escapeHtml(it.code)}</span>` : ''}
        </td>
        <td class="py-1.5 px-2 text-right text-slate-500 whitespace-nowrap">${qtyStr} ${escapeHtml(it.unit)} × ${formatBRL(it.unitPrice)}</td>
        <td class="py-1.5 pl-2 text-right font-bold text-slate-800 whitespace-nowrap">${formatBRL(it.totalPrice)}</td>
      </tr>`;
  }).join('');

  const footParts = [];
  if (tx.nfceGross != null && Number(tx.nfceDiscount || 0) > 0) footParts.push(`Subtotal: ${formatBRL(tx.nfceGross)}`);
  if (Number(tx.nfceDiscount || 0) > 0) footParts.push(`<span class="text-emerald-700 font-semibold">Desconto: -${formatBRL(tx.nfceDiscount)}</span>`);
  footParts.push(`<strong class="text-slate-800">Pago: ${formatBRL(tx.amount)}</strong>`);
  if (Number(tx.nfceTaxes || 0) > 0) footParts.push(`Tributos aprox.: ${formatBRL(tx.nfceTaxes)}`);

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
  if (!appState.scriptUrl) {
    panel.innerHTML = '<div class="text-[11px] text-amber-700 py-1.5">Conecte o Google Sheets em Configurações para carregar os itens.</div>';
    return;
  }
  const cacheKey = getNfceCacheKeyForTx(tx);
  nfceItemsCache.delete(cacheKey);
  panel.innerHTML = renderNfceInlineBodyHtml(tx);
  lucide.createIcons();
  try {
    const qs = new URLSearchParams({ action: 'nfce_items', txId: tx.id, accessKey: tx.nfceKey || '' });
    const j = await (await fetch(`${appState.scriptUrl}?${qs}`)).json();
    nfceItemsCache.set(cacheKey, j.ok ? (j.items || []) : { error: j.error || 'Erro ao buscar itens.' });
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
  if (!appState.scriptUrl) return showToast('Conecte o Google Sheets para consultar os itens.', 'error');
  document.getElementById('nfce-items-modal-title').textContent = `Itens — ${tx.description}`;
  document.getElementById('nfce-items-search-bar').classList.add('hidden');
  document.getElementById('nfce-items-stats').classList.add('hidden');
  document.getElementById('nfce-items-modal-body').innerHTML = '<div class="p-6 text-center text-slate-400">Buscando itens na planilha...</div>';
  document.getElementById('modal-nfce-items').classList.remove('hidden');
  lucide.createIcons();

  try {
    const qs = new URLSearchParams({ action: 'nfce_items', txId: tx.id, accessKey: tx.nfceKey || '' });
    const j = await (await fetch(`${appState.scriptUrl}?${qs}`)).json();
    if (j.ok) nfceItemsCache.set(getNfceCacheKeyForTx(tx), j.items || []);
    renderNfceItemsTable(j, true);
  } catch {
    document.getElementById('nfce-items-modal-body').innerHTML = '<div class="p-6 text-center text-rose-600">Erro ao carregar itens da planilha.</div>';
  }
}

function openNfceItemsSearchModal() {
  if (!appState.scriptUrl) return showToast('Conecte o Google Sheets para consultar Itens_NFCe.', 'error');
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
  document.getElementById('nfce-items-modal-body').innerHTML = '<div class="p-6 text-center text-slate-400">Consultando Itens_NFCe...</div>';
  try {
    const qs = new URLSearchParams({ action: 'nfce_items', q, month, limit: '500' });
    const j = await (await fetch(`${appState.scriptUrl}?${qs}`)).json();
    renderNfceItemsTable(j, false);
  } catch {
    document.getElementById('nfce-items-modal-body').innerHTML = '<div class="p-6 text-center text-rose-600">Erro ao consultar Itens_NFCe. Verifique se o Code.gs v4 foi implantado.</div>';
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
  const items = res.items || [];
  if (!items.length) {
    statsWrap.classList.add('hidden');
    body.innerHTML = '<div class="p-6 text-center text-slate-400">Nenhum item encontrado na aba Itens_NFCe.</div>';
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
        <td class="px-3 py-2 whitespace-nowrap text-right text-slate-600">${qtyStr} ${escapeHtml(it.unit)}</td>
        <td class="px-3 py-2 whitespace-nowrap text-right text-slate-600">${formatBRL(it.unitPrice)}</td>
        <td class="px-3 py-2 whitespace-nowrap text-right font-bold text-slate-900">${formatBRL(it.totalPrice)}</td>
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
