/**
 * ============================================================================
 * ORÇAMENTO FAMILIAR v9.3 — CONTROLADOR PRINCIPAL (app.js)
 * ============================================================================
 */
(function () {
  'use strict';

  var APP_VERSION = '9.3.0';
  var STORAGE_KEY = 'orcamento_familiar_v3';
  var DEMO_KEY = 'orcamento_familiar_demo_v1';
  var LAST_USER_KEY = 'orcamento_familiar_last_user';
  var NFCE_CACHE_KEY = 'orcamento_familiar_nfce_items_v1';
  var PRIVACY_KEY = 'orcamento_familiar_privacy';
  var SIM_KEY = 'orcamento_familiar_sim_v1';

  var MONTH_NAMES = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
  ];

  var DEFAULT_CATEGORIES = [
    {
      group: 'Receita', type: 'income',
      items: [
        { code: 'R1', name: 'Salário / Adiantamento' },
        { code: 'R2', name: 'Pró-labore / PJ' },
        { code: 'R3', name: 'Freelance / Extra' },
        { code: 'R4', name: 'Rendimentos' },
        { code: 'R5', name: 'Reembolso' },
        { code: 'R6', name: 'Outras Receitas' }
      ]
    },
    {
      group: 'Moradia', type: 'expense',
      items: [
        { code: 'M1', name: 'Prestação / Aluguel' },
        { code: 'M2', name: 'Condomínio' },
        { code: 'M3', name: 'Energia Elétrica' },
        { code: 'M4', name: 'Gás' },
        { code: 'M5', name: 'Água / Saneamento' },
        { code: 'M6', name: 'IPTU / Taxas' },
        { code: 'M10', name: 'Manutenção / Casa' },
        { code: 'M12', name: 'Internet / TV' }
      ]
    },
    {
      group: 'Alimentação', type: 'expense',
      items: [
        { code: 'A1', name: 'Supermercado' },
        { code: 'A2', name: 'Padaria / Feira' },
        { code: 'A3', name: 'Açougue' },
        { code: 'A4', name: 'Refeição fora de casa' },
        { code: 'A5', name: 'Outros' }
      ]
    },
    {
      group: 'Transporte', type: 'expense',
      items: [
        { code: 'T1', name: 'Combustível' },
        { code: 'T2', name: 'Seguro / IPVA' },
        { code: 'T3', name: 'Transporte Público' },
        { code: 'T4', name: 'App / Estacionamento / Pedágio' },
        { code: 'T5', name: 'Multas' },
        { code: 'T6', name: 'Manutenção / Lavagem / Óleo' }
      ]
    },
    {
      group: 'Saúde', type: 'expense',
      items: [
        { code: 'S1', name: 'Plano de Saúde' },
        { code: 'S2', name: 'Medicamentos' },
        { code: 'S3', name: 'Consultas / Exames' },
        { code: 'S4', name: 'Odontologia' }
      ]
    },
    {
      group: 'Lazer', type: 'expense',
      items: [
        { code: 'L1', name: 'Passeios / Cinema' },
        { code: 'L2', name: 'Restaurantes / Festas' },
        { code: 'L3', name: 'Assinaturas / Games' },
        { code: 'L4', name: 'Viagens' }
      ]
    },
    {
      group: 'Educação', type: 'expense',
      items: [
        { code: 'E1', name: 'Mensalidade / Escola' },
        { code: 'E2', name: 'Cursos / Livros' },
        { code: 'E3', name: 'Material Escolar' }
      ]
    },
    {
      group: 'Pessoais', type: 'expense',
      items: [
        { code: 'P1', name: 'Vestuário / Calçados' },
        { code: 'P2', name: 'Cabeleireiro / Higiene' },
        { code: 'P3', name: 'Presentes / Doações' },
        { code: 'P4', name: 'Outros' }
      ]
    },
    {
      group: 'Financeiro', type: 'expense',
      items: [
        { code: 'F1', name: 'Empréstimos' },
        { code: 'F2', name: 'Tarifas / Juros / Impostos' }
      ]
    }
  ];

  /* --------------------------- Estado Global ------------------------------ */
  var appState = createEmptyState();
  var isDemoMode = false;
  var currentUser = null;
  var selectedLoginUserId = null;
  var pinBuffer = '';
  var currentTab = 'dashboard';
  var dashYearMonth = getTodayYM();
  var lastCloudEpoch = 0;
  var syncTimer = null;
  var isSyncing = false;
  var pendingScannedDoc = null;
  var expandedTxIds = {};
  var nfceItemsCache = loadNfceCache();
  var simScenarios = loadSimScenarios();
  var partialPayTxId = null;
  var deleteScopeTxId = null;
  var resetCountdown = 0;
  var resetTimer = null;
  var deferredInstallPrompt = null;
  var charts = { rd: null, groups: null, proj: null, sim: null };

  /* ----------------------------- Utilitários ------------------------------ */
  function $(id) { return document.getElementById(id); }

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBRL(val) {
    var n = Number(val || 0);
    if (isNaN(n)) n = 0;
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function formatDateBR(iso) {
    if (!iso || typeof iso !== 'string') return '—';
    var parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function getTodayISO() {
    var d = new Date();
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  function getTodayYM() {
    return getTodayISO().slice(0, 7);
  }

  function addMonthsYM(ym, delta) {
    var p = ym.split('-');
    var y = parseInt(p[0], 10);
    var m = parseInt(p[1], 10) - 1 + delta;
    var d = new Date(y, m, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function addMonthsISO(iso, delta, clampDay) {
    var p = iso.split('-');
    var y = parseInt(p[0], 10);
    var m = parseInt(p[1], 10) - 1 + delta;
    var day = clampDay || parseInt(p[2], 10);
    var target = new Date(y, m, 1);
    var maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    var finalDay = Math.min(Math.max(1, day), maxDay);
    return target.getFullYear() + '-' +
      String(target.getMonth() + 1).padStart(2, '0') + '-' +
      String(finalDay).padStart(2, '0');
  }

  function ymLabel(ym, shortMode) {
    var p = ym.split('-');
    var y = p[0];
    var mIdx = parseInt(p[1], 10) - 1;
    var name = MONTH_NAMES[mIdx] || '';
    if (shortMode) {
      return name.slice(0, 3).charAt(0).toUpperCase() + name.slice(1, 3) + '/' + y.slice(2);
    }
    return name.charAt(0).toUpperCase() + name.slice(1) + ' de ' + y;
  }

  function genId(prefix) {
    return (prefix || 'tx') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  }

  function toast(msg, kind) {
    var container = $('toastContainer');
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(function () { el.remove(); }, 220);
    }, 3400);
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function isCurrentUserAdmin() {
    return Boolean(currentUser && currentUser.isAdmin === true);
  }

  /* ------------------------- Estado & Persistência ------------------------ */
  function createEmptyState() {
    return {
      scriptUrl: '',
      users: [],
      cards: [],
      categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
      transactions: []
    };
  }

  function normalizeState(raw) {
    var base = createEmptyState();
    if (!raw || typeof raw !== 'object') return base;
    base.scriptUrl = String(raw.scriptUrl || '').trim();
    base.users = Array.isArray(raw.users) ? raw.users.map(function (u) {
      return {
        id: String(u.id || genId('u')),
        name: String(u.name || 'Usuário'),
        pin: String(u.pin || '000000'),
        color: String(u.color || '#1D7A58'),
        initBank: Number(u.initBank || 0),
        initWallet: Number(u.initWallet || 0),
        isAdmin: Boolean(u.isAdmin)
      };
    }) : [];
    base.cards = Array.isArray(raw.cards) ? raw.cards.map(function (c) {
      return {
        id: String(c.id || genId('cc')),
        name: String(c.name || 'Cartão'),
        ownerId: String(c.ownerId || ''),
        limit: Number(c.limit || 0),
        closeDay: Math.min(31, Math.max(1, Number(c.closeDay || 1))),
        dueDay: Math.min(31, Math.max(1, Number(c.dueDay || 10)))
      };
    }) : [];
    base.categories = (Array.isArray(raw.categories) && raw.categories.length > 0)
      ? raw.categories
      : JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));

    base.transactions = Array.isArray(raw.transactions) ? raw.transactions.map(function (t) {
      var amt = Number(t.amount || 0);
      var isCard = (t.payment === 'CC' || t.payment === 'PC');
      var isPending = (t.status === 'pending');
      var hasPaidField = (typeof t.paid === 'boolean');
      var hasPaidAmt = (typeof t.paidAmount === 'number' && !isNaN(t.paidAmount));
      var paid = hasPaidField ? t.paid : (!isCard && !isPending);
      var paidAmount = hasPaidAmt ? t.paidAmount : (paid ? amt : 0);
      if (paid && paidAmount < amt) paidAmount = amt;
      if (paidAmount >= amt && amt > 0) paid = true;

      return Object.assign({}, t, {
        id: String(t.id || genId('tx')),
        date: String(t.date || getTodayISO()),
        dueDay: Number(t.dueDay || (String(t.date || getTodayISO()).split('-')[2]) || 1),
        amount: amt,
        status: isPending ? 'pending' : 'confirmed',
        paid: paid,
        paidAmount: Number(paidAmount.toFixed(2))
      });
    }) : [];

    return base;
  }

  function createDemoState() {
    var today = getTodayISO();
    var ym = today.slice(0, 7);
    var prevYm = addMonthsYM(ym, -1);
    var nextYm = addMonthsYM(ym, 1);
    var nextYm2 = addMonthsYM(ym, 2);
    var u1 = { id: 'u_demo_1', name: 'Carlos', pin: '123456', color: '#1D7A58', initBank: 2450.00, initWallet: 180.00, isAdmin: true };
    var u2 = { id: 'u_demo_2', name: 'Marina', pin: '123456', color: '#7C3AED', initBank: 1200.00, initWallet: 120.00, isAdmin: false };
    var c1 = { id: 'cc_demo_1', name: 'Cartão Verde', ownerId: u1.id, limit: 3500, closeDay: 1, dueDay: 10 };
    var c2 = { id: 'cc_demo_2', name: 'Cartão Azul', ownerId: u2.id, limit: 2000, closeDay: 20, dueDay: 28 };

    var nfceTxId = 'tx_demo_nfce_1';
    nfceItemsCache[nfceTxId] = [
      { seq: 1, code: '101', description: 'ARROZ TIPO 1 5KG', qty: 1, unit: 'UN', unitPrice: 28.90, totalPrice: 28.90 },
      { seq: 2, code: '204', description: 'CAFE TORRADO 500G', qty: 1, unit: 'UN', unitPrice: 22.50, totalPrice: 22.50 },
      { seq: 3, code: '309', description: 'LEITE INTEGRAL 1L', qty: 6, unit: 'UN', unitPrice: 4.89, totalPrice: 29.34 },
      { seq: 4, code: '412', description: 'FILE PEITO FRANGO 1KG', qty: 2, unit: 'KG', unitPrice: 19.90, totalPrice: 39.80 },
      { seq: 5, code: '518', description: 'BANANA PRATA KG', qty: 1.5, unit: 'KG', unitPrice: 6.40, totalPrice: 9.60 }
    ];
    saveNfceCache();

    return {
      scriptUrl: '',
      users: [u1, u2],
      cards: [c1, c2],
      categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
      transactions: [
        { id: 'tx_demo_inc1', date: ym + '-05', dueDay: 5, userId: u1.id, userName: u1.name, type: 'income', code: 'R1', group: 'Receita', subgroup: 'Salário / Adiantamento', payment: 'DP', amount: 6500, description: 'Salário Mensal', status: 'confirmed', paid: true, paidAmount: 6500 },
        { id: 'tx_demo_inc2', date: ym + '-05', dueDay: 5, userId: u2.id, userName: u2.name, type: 'income', code: 'R2', group: 'Receita', subgroup: 'Pró-labore / PJ', payment: 'DP', amount: 3200, description: 'Receita Consultoria', status: 'confirmed', paid: true, paidAmount: 3200 },
        { id: 'tx_demo_rent', date: ym + '-10', dueDay: 10, userId: u1.id, userName: u1.name, type: 'expense', code: 'M1', group: 'Moradia', subgroup: 'Prestação / Aluguel', payment: 'DB', amount: 1650, description: 'Aluguel Residencial', status: 'confirmed', paid: true, paidAmount: 1650, isRecurring: true, seriesId: 's_demo_rent', postMode: 'confirm' },
        { id: 'tx_demo_rent_n1', date: nextYm + '-10', dueDay: 10, userId: u1.id, userName: u1.name, type: 'expense', code: 'M1', group: 'Moradia', subgroup: 'Prestação / Aluguel', payment: 'DB', amount: 1650, description: 'Aluguel Residencial', status: 'pending', paid: false, paidAmount: 0, isRecurring: true, seriesId: 's_demo_rent', postMode: 'confirm' },
        { id: 'tx_demo_pend', date: prevYm + '-28', dueDay: 28, userId: u1.id, userName: u1.name, type: 'expense', code: 'M3', group: 'Moradia', subgroup: 'Energia Elétrica', payment: 'DB', amount: 248.30, description: 'Fatura Energia (NF3e)', status: 'pending', paid: false, paidAmount: 0, isRecurring: true, postMode: 'confirm' },
        { id: 'tx_demo_partial', date: ym + '-12', dueDay: 12, userId: u2.id, userName: u2.name, type: 'expense', code: 'E1', group: 'Educação', subgroup: 'Mensalidade / Escola', payment: 'DB', amount: 600, description: 'Curso de Idiomas (pagamento parcial)', status: 'confirmed', paid: false, paidAmount: 300 },
        { id: nfceTxId, date: ym + '-10', purchaseDate: prevYm + '-29', dueDay: 10, userId: u1.id, userName: u1.name, type: 'expense', code: 'A1', group: 'Alimentação', subgroup: 'Supermercado', payment: 'CC', cardId: c1.id, amount: 130.14, description: 'SUPERMERCADO MODELO LTDA', status: 'confirmed', paid: false, paidAmount: 0, nfceKey: '41261200000000000100650010000012341000012345', nfceNumber: '1234', hasNfceItems: true, nfceItemCount: 5 },
        { id: 'tx_demo_pc1', date: ym + '-10', purchaseDate: prevYm + '-15', dueDay: 10, userId: u1.id, userName: u1.name, type: 'expense', code: 'P4', group: 'Pessoais', subgroup: 'Outros', payment: 'PC', cardId: c1.id, amount: 220, installmentCurrent: 1, installmentTotal: 3, seriesId: 's_demo_pc', description: 'Eletrodoméstico', status: 'confirmed', paid: false, paidAmount: 0 },
        { id: 'tx_demo_pc2', date: nextYm + '-10', purchaseDate: prevYm + '-15', dueDay: 10, userId: u1.id, userName: u1.name, type: 'expense', code: 'P4', group: 'Pessoais', subgroup: 'Outros', payment: 'PC', cardId: c1.id, amount: 220, installmentCurrent: 2, installmentTotal: 3, seriesId: 's_demo_pc', description: 'Eletrodoméstico', status: 'confirmed', paid: false, paidAmount: 0 },
        { id: 'tx_demo_pc3', date: nextYm2 + '-10', purchaseDate: prevYm + '-15', dueDay: 10, userId: u1.id, userName: u1.name, type: 'expense', code: 'P4', group: 'Pessoais', subgroup: 'Outros', payment: 'PC', cardId: c1.id, amount: 220, installmentCurrent: 3, installmentTotal: 3, seriesId: 's_demo_pc', description: 'Eletrodoméstico', status: 'confirmed', paid: false, paidAmount: 0 },
        { id: 'tx_demo_inv', date: ym + '-06', dueDay: 6, userId: u1.id, userName: u1.name, type: 'invest_deposit', code: 'INV+', group: 'Investimentos', subgroup: 'Aporte', payment: 'DB', amount: 800, description: 'Reserva CDB 100% CDI', status: 'confirmed', paid: true, paidAmount: 800 },
        { id: 'tx_demo_f_inc', date: nextYm + '-05', dueDay: 5, userId: u1.id, userName: u1.name, type: 'income', code: 'R1', group: 'Receita', subgroup: 'Salário / Adiantamento', payment: 'DP', amount: 6500, description: 'Salário Mensal', status: 'confirmed', paid: false, paidAmount: 0 }
      ]
    };
  }

  function loadLocalState(demo) {
    try {
      var key = demo ? DEMO_KEY : STORAGE_KEY;
      var raw = localStorage.getItem(key);
      if (!raw) return demo ? createDemoState() : createEmptyState();
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return demo ? createDemoState() : createEmptyState();
    }
  }

  function saveState(shouldPush) {
    var key = isDemoMode ? DEMO_KEY : STORAGE_KEY;
    try {
      localStorage.setItem(key, JSON.stringify(appState));
    } catch (e) {
      toast('Aviso: armazenamento local cheio.', 'warn');
    }
    if (shouldPush && !isDemoMode && appState.scriptUrl) {
      pushToCloud();
    }
  }

  function loadNfceCache() {
    try {
      return JSON.parse(localStorage.getItem(NFCE_CACHE_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function saveNfceCache() {
    try {
      localStorage.setItem(NFCE_CACHE_KEY, JSON.stringify(nfceItemsCache));
    } catch (e) {}
  }

  function loadSimScenarios() {
    try {
      return JSON.parse(localStorage.getItem(SIM_KEY) || '[]') || [];
    } catch (e) {
      return [];
    }
  }

  function saveSimScenarios() {
    try {
      localStorage.setItem(SIM_KEY, JSON.stringify(simScenarios));
    } catch (e) {}
  }

  /* ----------------------- Sincronização Google Sheets -------------------- */
  function setSyncStatus(status, label) {
    var dot = $('syncDot');
    var text = $('syncLabel');
    if (dot) dot.className = 'sync-dot ' + status;
    if (text) text.textContent = label || '';
  }

  async function pingCloud(urlOverride) {
    var url = String(urlOverride || appState.scriptUrl || '').trim();
    if (!url) return { ok: false, error: 'URL não configurada.' };
    var sep = url.indexOf('?') > -1 ? '&' : '?';
    var res = await fetch(url + sep + 'action=ping&_=' + Date.now(), { method: 'GET' });
    return res.json();
  }

  async function pullFromCloud(silent, urlOverride) {
    if (isDemoMode) return false;
    var url = String(urlOverride || appState.scriptUrl || '').trim();
    if (!url) {
      setSyncStatus('offline', 'Local');
      return false;
    }
    if (isSyncing) return false;
    isSyncing = true;
    if (!silent) setSyncStatus('syncing', 'Baixando...');

    try {
      var sep = url.indexOf('?') > -1 ? '&' : '?';
      var res = await fetch(url + sep + 'action=load&_=' + Date.now(), { method: 'GET' });
      var json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Falha no carregamento');

      if (json.data) {
        var cloudEpoch = Number(json.epoch || 0);
        if (!silent || cloudEpoch > lastCloudEpoch || appState.users.length === 0) {
          appState = normalizeState(json.data);
          appState.scriptUrl = url;
          lastCloudEpoch = cloudEpoch;
          saveState(false);
          if (!currentUser) {
            renderLogin();
          } else {
            var stillExists = appState.users.find(function (u) { return u.id === currentUser.id; });
            if (stillExists) currentUser = stillExists;
            populateSelects();
            renderAll();
          }
          if (!silent) toast('Sincronizado com Google Sheets (' + (json.chunks || 1) + ' bloco(s)).', 'success');
        }
      } else if (!silent) {
        toast('Planilha conectada (ainda vazia).', 'warn');
      }

      setSyncStatus('synced', json.updatedAt ? ('Nuvem ' + json.updatedAt.slice(11, 16)) : 'Sincronizado');
      updateSyncInfoLabel(json);
      return true;
    } catch (err) {
      setSyncStatus('error', navigator.onLine ? 'Erro sync' : 'Offline');
      if (!silent) toast('Erro ao baixar da nuvem: ' + err.message, 'error');
      return false;
    } finally {
      isSyncing = false;
    }
  }

  async function pushToCloud() {
    if (isDemoMode || !appState.scriptUrl) return;
    setSyncStatus('syncing', 'Salvando...');
    try {
      // text/plain evita preflight CORS no Google Apps Script
      var res = await fetch(appState.scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'save', data: appState })
      });
      var json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Erro ao gravar na planilha');
      lastCloudEpoch = Number(json.epoch || Date.now());
      setSyncStatus('synced', json.updatedAt ? ('Salvo ' + json.updatedAt.slice(11, 16)) : 'Sincronizado');
      updateSyncInfoLabel(json);
    } catch (err) {
      setSyncStatus('error', navigator.onLine ? 'Erro envio' : 'Offline');
      toast('Falha ao enviar p/ nuvem (salvo localmente): ' + err.message, 'warn');
    }
  }

  async function pushNfceItemsToCloud(tx, items) {
    if (!tx || !Array.isArray(items) || items.length === 0) return;
    nfceItemsCache[tx.id] = items;
    saveNfceCache();

    if (isDemoMode || !appState.scriptUrl) return;
    try {
      await fetch(appState.scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'save_nfce_items',
          txId: tx.id,
          key: tx.nfceKey || '',
          purchaseDate: tx.purchaseDate || tx.date,
          issuer: tx.description || '',
          cnpj: tx.cnpj || '',
          number: tx.nfceNumber || '',
          group: tx.group || '',
          subgroup: tx.subgroup || '',
          userName: tx.userName || '',
          items: items
        })
      });
    } catch (err) {
      toast('Itens salvos localmente (falha ao enviar p/ aba Itens_NFCe).', 'warn');
    }
  }

  async function deleteNfceItemsFromCloud(txId) {
    if (nfceItemsCache[txId]) {
      delete nfceItemsCache[txId];
      saveNfceCache();
    }
    if (isDemoMode || !appState.scriptUrl) return;
    try {
      await fetch(appState.scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'delete_nfce_items', txId: txId })
      });
    } catch (e) {}
  }

  async function fetchNfceItemsForTx(tx) {
    if (nfceItemsCache[tx.id] && nfceItemsCache[tx.id].length > 0) {
      return nfceItemsCache[tx.id];
    }
    if (isDemoMode || !appState.scriptUrl) return [];
    var sep = appState.scriptUrl.indexOf('?') > -1 ? '&' : '?';
    var q = 'action=load_nfce_items&txId=' + encodeURIComponent(tx.id);
    if (tx.nfceKey) q += '&key=' + encodeURIComponent(tx.nfceKey);
    var res = await fetch(appState.scriptUrl + sep + q + '&_=' + Date.now(), { method: 'GET' });
    var json = await res.json();
    if (json.ok && Array.isArray(json.items) && json.items.length > 0) {
      nfceItemsCache[tx.id] = json.items;
      saveNfceCache();
      return json.items;
    }
    return [];
  }

  function updateSyncInfoLabel(meta) {
    var el = $('cfgSyncInfo');
    if (!el || !meta) return;
    var parts = [];
    if (meta.version) parts.push('Backend ' + meta.version);
    if (meta.chunks) parts.push(meta.chunks + ' bloco(s) em Dados');
    if (meta.updatedAt) parts.push('Última gravação: ' + meta.updatedAt);
    el.textContent = parts.join(' • ');
  }

  function startAutoPolling() {
    if (syncTimer) clearInterval(syncTimer);
    syncTimer = setInterval(function () {
      if (!isDemoMode && appState.scriptUrl && document.visibilityState === 'visible' && navigator.onLine) {
        pullFromCloud(true);
      }
    }, 30000);
  }

  /* ----------------------- Cálculos Financeiros --------------------------- */
  function isCardPayment(p) { return p === 'CC' || p === 'PC'; }
  function isWalletPayment(p) { return p === 'DI' || p === 'RD' || p === 'SQ'; }

  function computeBalances(state, upToDateInclusive) {
    var perUser = {};
    var totalBank = 0;
    var totalWallet = 0;

    state.users.forEach(function (u) {
      perUser[u.id] = {
        id: u.id,
        name: u.name,
        color: u.color,
        bank: Number(u.initBank || 0),
        wallet: Number(u.initWallet || 0)
      };
    });

    state.transactions.forEach(function (tx) {
      if (tx.status === 'pending') return;
      if (upToDateInclusive && tx.date > upToDateInclusive) return;
      if (isCardPayment(tx.payment)) return; // CC/PC só reduzem conta ao pagar fatura

      var u = perUser[tx.userId];
      var amt = Number(tx.amount || 0);

      if (tx.type === 'income') {
        if (tx.payment === 'RD') {
          if (u) u.wallet += amt;
        } else {
          if (u) u.bank += amt;
        }
      } else if (tx.type === 'expense') {
        if (tx.payment === 'DI') {
          if (u) u.wallet -= amt;
        } else if (tx.payment === 'SQ') {
          if (u) { u.bank -= amt; u.wallet += amt; }
        } else {
          if (u) u.bank -= amt;
        }
      } else if (tx.type === 'invest_deposit') {
        if (tx.payment === 'DI') {
          if (u) u.wallet -= amt;
        } else {
          if (u) u.bank -= amt;
        }
      } else if (tx.type === 'invest_withdraw') {
        if (tx.payment === 'DI') {
          if (u) u.wallet += amt;
        } else {
          if (u) u.bank += amt;
        }
      }
    });

    Object.keys(perUser).forEach(function (id) {
      totalBank += perUser[id].bank;
      totalWallet += perUser[id].wallet;
    });

    return { perUser: perUser, totalBank: totalBank, totalWallet: totalWallet };
  }

  function computeInvestmentsTotal(state) {
    var total = 0;
    state.transactions.forEach(function (tx) {
      if (tx.status === 'pending') return;
      if (tx.type === 'invest_deposit') total += Number(tx.amount || 0);
      else if (tx.type === 'invest_withdraw') total -= Number(tx.amount || 0);
    });
    return total;
  }

  function computeMonthKPIs(state, ym) {
    var income = 0, expense = 0, cardBill = 0, paidTotal = 0, openTotal = 0;
    var byGroup = {};

    state.transactions.forEach(function (tx) {
      if (!tx.date || tx.date.slice(0, 7) !== ym) return;
      if (tx.status === 'pending') return;
      if (tx.type === 'invest_deposit' || tx.type === 'invest_withdraw') return;

      var amt = Number(tx.amount || 0);
      if (tx.type === 'income') {
        income += amt;
      } else if (tx.type === 'expense') {
        expense += amt;
        if (isCardPayment(tx.payment)) cardBill += amt;
        var g = tx.group || 'Outros';
        byGroup[g] = (byGroup[g] || 0) + amt;
        var pAmt = tx.paid ? amt : Math.min(amt, Math.max(0, Number(tx.paidAmount || 0)));
        paidTotal += pAmt;
        openTotal += Math.max(0, amt - pAmt);
      }
    });

    var balance = income - expense;
    return {
      income: income,
      expense: expense,
      balance: balance,
      cardBill: cardBill,
      paidTotal: paidTotal,
      openTotal: openTotal,
      byGroup: byGroup
    };
  }

  function getOverduePending(state) {
    var today = getTodayISO();
    return state.transactions
      .filter(function (tx) { return tx.status === 'pending' && tx.date <= today; })
      .sort(function (a, b) { return a.date.localeCompare(b.date); });
  }

  function getAllPending(state) {
    return state.transactions
      .filter(function (tx) { return tx.status === 'pending'; })
      .sort(function (a, b) { return a.date.localeCompare(b.date); });
  }

  function computeCardUsage(state, cardId) {
    var used = 0;
    state.transactions.forEach(function (tx) {
      if (tx.cardId !== cardId || tx.type !== 'expense') return;
      if (tx.paid) return;
      var remaining = Math.max(0, Number(tx.amount || 0) - Number(tx.paidAmount || 0));
      used += remaining;
    });
    return used;
  }

  function suggestCardDueYM(purchaseIso, closeDay) {
    if (!purchaseIso) return getTodayYM();
    var p = purchaseIso.split('-');
    var day = parseInt(p[2], 10);
    var ym = p[0] + '-' + p[1];
    // Se comprou no dia do fechamento ou depois, vai para a fatura seguinte
    if (day >= Number(closeDay || 1)) {
      return addMonthsYM(ym, 1);
    }
    return ym;
  }

  function computeProjection(state, startYm, monthsCount) {
    var todayIso = getTodayISO();
    var todayYm = todayIso.slice(0, 7);
    var balNow = computeBalances(state, todayIso);
    var running = balNow.totalBank + balNow.totalWallet;
    var rows = [];

    for (var i = 0; i < monthsCount; i++) {
      var ym = addMonthsYM(startYm, i);
      var inc = 0, exp = 0, remDelta = 0;
      state.transactions.forEach(function (tx) {
        if (!tx.date || tx.date.slice(0, 7) !== ym) return;
        if (tx.type === 'invest_deposit' || tx.type === 'invest_withdraw') return;
        var amt = Number(tx.amount || 0);
        if (tx.type === 'income') inc += amt;
        else if (tx.type === 'expense') exp += amt;

        if (ym === todayYm) {
          // Inclui lançamentos futuros ou ainda pendentes no mês atual no saldo projetado
          if (tx.status === 'pending' || tx.date > todayIso) {
            remDelta += (tx.type === 'income' ? amt : -amt);
          }
        }
      });
      var net = inc - exp;
      if (ym === todayYm) {
        running += remDelta;
      } else if (ym > todayYm) {
        running += net;
      }
      rows.push({ ym: ym, label: ymLabel(ym, true), income: inc, expense: exp, net: net, projected: running });
    }
    return rows;
  }

  /* ----------------------------- Render Login ----------------------------- */
  function renderLogin() {
    $('loginScreen').classList.remove('hidden');
    $('appShell').classList.add('hidden');
    $('loginCloudBadge').classList.toggle('hidden', !appState.scriptUrl);

    if (appState.users.length === 0) {
      $('onboardingPanel').classList.remove('hidden');
      $('userLoginPanel').classList.add('hidden');
    } else {
      $('onboardingPanel').classList.add('hidden');
      $('userLoginPanel').classList.remove('hidden');
      renderAvatarGrid();

      if (selectedLoginUserId) {
        var found = appState.users.find(function (u) { return u.id === selectedLoginUserId; });
        if (found) showPinForUser(found);
        else hidePinPanel();
      } else {
        hidePinPanel();
      }
    }
    refreshIcons();
  }

  function renderAvatarGrid() {
    var grid = $('avatarGrid');
    grid.innerHTML = appState.users.map(function (u) {
      var initials = u.name.trim().slice(0, 2).toUpperCase();
      var role = u.isAdmin ? 'Admin' : 'Membro';
      return '<button type="button" data-select-user="' + esc(u.id) + '" class="flex flex-col items-center gap-1.5 p-3 rounded-2xl border border-[#DCE3DF] hover:border-[#1D7A58] hover:bg-[#E6F4EE]/50 transition cursor-pointer">' +
        '<span class="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-base shadow-sm" style="background:' + esc(u.color) + '">' + esc(initials) + '</span>' +
        '<span class="text-sm font-semibold truncate max-w-full">' + esc(u.name) + '</span>' +
        '<span class="text-[10px] text-[#5A6B62]">' + role + '</span>' +
      '</button>';
    }).join('');
    grid.querySelectorAll('[data-select-user]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var uid = btn.getAttribute('data-select-user');
        var u = appState.users.find(function (x) { return x.id === uid; });
        if (u) showPinForUser(u);
      });
    });
  }

  function showPinForUser(user) {
    selectedLoginUserId = user.id;
    pinBuffer = '';
    $('avatarGrid').classList.add('hidden');
    $('pinEntryPanel').classList.remove('hidden');
    $('selectedUserAvatar').textContent = user.name.trim().slice(0, 2).toUpperCase();
    $('selectedUserAvatar').style.background = user.color;
    $('selectedUserName').textContent = user.name;
    $('pinErrorMsg').textContent = '';
    updatePinDots();
  }

  function hidePinPanel() {
    selectedLoginUserId = null;
    pinBuffer = '';
    $('avatarGrid').classList.remove('hidden');
    $('pinEntryPanel').classList.add('hidden');
  }

  function updatePinDots() {
    var dots = $('pinDots').querySelectorAll('.pin-dot');
    dots.forEach(function (dot, idx) {
      dot.classList.toggle('filled', idx < pinBuffer.length);
    });
  }

  function enterPinDigit(d) {
    if (pinBuffer.length >= 6) return;
    pinBuffer += d;
    updatePinDots();
    $('pinErrorMsg').textContent = '';
    if (pinBuffer.length === 6) {
      var u = appState.users.find(function (x) { return x.id === selectedLoginUserId; });
      if (u && String(u.pin) === pinBuffer) {
        loginAs(u);
      } else {
        $('pinErrorMsg').textContent = 'PIN incorreto. Tente novamente.';
        pinBuffer = '';
        setTimeout(updatePinDots, 160);
      }
    }
  }

  function loginAs(user) {
    currentUser = user;
    try { localStorage.setItem(LAST_USER_KEY, user.id); } catch (e) {}
    $('loginScreen').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    $('headerUserAvatar').textContent = user.name.trim().slice(0, 2).toUpperCase();
    $('headerUserAvatar').style.background = user.color;
    $('demoHeaderBadge').classList.toggle('hidden', !isDemoMode);

    if (isDemoMode) {
      setSyncStatus('demo', 'Modo Demo');
    } else if (appState.scriptUrl) {
      pullFromCloud(true);
    } else {
      setSyncStatus('offline', 'Local');
    }

    initDefaultFormValues();
    populateSelects();
    switchTab('dashboard');
    startAutoPolling();
    refreshIcons();
  }

  /* ------------------------------ Navegação ------------------------------- */
  function switchTab(tabName) {
    currentTab = tabName;
    document.querySelectorAll('.tab-panel').forEach(function (el) {
      el.classList.toggle('hidden', el.id !== 'tab-' + tabName);
    });
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabName);
    });
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderAll() {
    updateNotifBadge();
    if (currentTab === 'dashboard') renderDashboard();
    else if (currentTab === 'extrato') renderExtrato();
    else if (currentTab === 'simulador') renderSimulator();
    else if (currentTab === 'config') renderConfig();
    refreshIcons();
  }

  function updateNotifBadge() {
    var overdue = getOverduePending(appState);
    var badge = $('notifBadge');
    if (overdue.length > 0) {
      badge.textContent = String(overdue.length);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  /* ----------------------------- Dashboard -------------------------------- */
  function renderDashboard() {
    $('dashMonthLabel').textContent = ymLabel(dashYearMonth, false);

    // Banner pendentes vencidos
    var overdue = getOverduePending(appState);
    var banner = $('pendingBanner');
    if (overdue.length > 0) {
      banner.classList.remove('hidden');
      $('pendingBannerTitle').textContent = overdue.length + ' lançamento(s) pendente(s) até hoje';
      $('pendingBannerList').innerHTML = overdue.slice(0, 3).map(function (tx) {
        return '<div class="flex items-center justify-between gap-2 bg-white/80 rounded-xl px-3 py-2 text-xs">' +
          '<div class="min-w-0">' +
            '<p class="font-semibold truncate">' + esc(tx.description) + '</p>' +
            '<p class="text-[#5A6B62]">' + formatDateBR(tx.date) + ' • <span class="money-val">' + formatBRL(tx.amount) + '</span></p>' +
          '</div>' +
          '<button type="button" data-confirm-tx="' + esc(tx.id) + '" class="btn btn-primary btn-sm shrink-0">Confirmar</button>' +
        '</div>';
      }).join('');
      banner.querySelectorAll('[data-confirm-tx]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          confirmPendingTx(btn.getAttribute('data-confirm-tx'));
        });
      });
    } else {
      banner.classList.add('hidden');
    }

    var balances = computeBalances(appState, getTodayISO());
    var investTotal = computeInvestmentsTotal(appState);
    var kpis = computeMonthKPIs(appState, dashYearMonth);

    $('kpiBanks').textContent = formatBRL(balances.totalBank);
    $('kpiWallets').textContent = formatBRL(balances.totalWallet);
    $('kpiCards').textContent = formatBRL(kpis.cardBill);
    $('kpiInvest').textContent = formatBRL(investTotal);
    $('kpiIncome').textContent = formatBRL(kpis.income);
    $('kpiExpense').textContent = formatBRL(kpis.expense);
    $('kpiPaidSplit').textContent = 'Pago: ' + formatBRL(kpis.paidTotal) + ' • Em aberto: ' + formatBRL(kpis.openTotal);
    $('kpiBalance').textContent = formatBRL(kpis.balance);
    $('kpiBalance').className = 'font-display font-bold text-xl tabular-nums money-val mt-0.5 ' +
      (kpis.balance >= 0 ? 'text-[#1D7A58]' : 'text-red-600');

    var health = $('healthBadge');
    if (kpis.balance < 0) {
      health.textContent = 'Déficit';
      health.className = 'badge badge-red';
    } else if (kpis.income > 0 && kpis.balance < kpis.income * 0.15) {
      health.textContent = 'Atenção';
      health.className = 'badge badge-amber';
    } else {
      health.textContent = 'No Azul';
      health.className = 'badge badge-green';
    }

    // Transparência Familiar
    var famGrid = $('familyTransparencyGrid');
    famGrid.innerHTML = appState.users.map(function (u) {
      var b = balances.perUser[u.id] || { bank: 0, wallet: 0 };
      var sum = b.bank + b.wallet;
      return '<div class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F4F6F5] border border-[#DCE3DF]">' +
        '<div class="flex items-center gap-2.5 min-w-0">' +
          '<span class="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0" style="background:' + esc(u.color) + '">' + esc(u.name.slice(0, 2).toUpperCase()) + '</span>' +
          '<div class="min-w-0">' +
            '<p class="text-sm font-semibold truncate">' + esc(u.name) + '</p>' +
            '<p class="text-[11px] text-[#5A6B62] money-val">C: ' + formatBRL(b.bank) + ' • D: ' + formatBRL(b.wallet) + '</p>' +
          '</div>' +
        '</div>' +
        '<span class="font-display font-bold text-sm tabular-nums money-val ' + (sum >= 0 ? 'text-[#1D7A58]' : 'text-red-600') + '">' + formatBRL(sum) + '</span>' +
      '</div>';
    }).join('');

    renderDashboardCharts(kpis);
  }

  function renderDashboardCharts(kpis) {
    if (!window.Chart) return;

    // 1. Receitas vs Despesas
    if (charts.rd) charts.rd.destroy();
    charts.rd = new Chart($('chartMonthRD'), {
      type: 'bar',
      data: {
        labels: ['Receitas', 'Despesas', 'Balanço'],
        datasets: [{
          data: [kpis.income, kpis.expense, kpis.balance],
          backgroundColor: ['#059669', '#DC2626', kpis.balance >= 0 ? '#1D7A58' : '#991B1B'],
          borderRadius: 10
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } }
      }
    });

    // 2. Despesas por Grupo
    if (charts.groups) charts.groups.destroy();
    var gLabels = Object.keys(kpis.byGroup);
    var gValues = gLabels.map(function (k) { return Number(kpis.byGroup[k].toFixed(2)); });
    var palette = ['#1D7A58', '#0284C7', '#D97706', '#DC2626', '#7C3AED', '#0D9488', '#EC4899', '#64748B', '#4F46E5'];
    charts.groups = new Chart($('chartMonthGroups'), {
      type: 'doughnut',
      data: {
        labels: gLabels.length ? gLabels : ['Sem despesas'],
        datasets: [{
          data: gLabels.length ? gValues : [1],
          backgroundColor: gLabels.length ? palette.slice(0, gLabels.length) : ['#E2E8F0'],
          borderWidth: 1
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } }
      }
    });

    // 3. Projeção 6 meses
    var proj = computeProjection(appState, dashYearMonth, 6);
    if (charts.proj) charts.proj.destroy();
    charts.proj = new Chart($('chartProjection'), {
      type: 'bar',
      data: {
        labels: proj.map(function (r) { return r.label; }),
        datasets: [
          { label: 'Receitas', data: proj.map(function (r) { return r.income; }), backgroundColor: 'rgba(5, 150, 105, 0.72)', borderRadius: 6, order: 2 },
          { label: 'Despesas', data: proj.map(function (r) { return r.expense; }), backgroundColor: 'rgba(220, 38, 38, 0.68)', borderRadius: 6, order: 2 },
          { label: 'Saldo Proj.', data: proj.map(function (r) { return r.projected; }), type: 'line', borderColor: '#1D7A58', backgroundColor: '#1D7A58', tension: 0.3, borderWidth: 2.5, pointRadius: 4, order: 1 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } }
      }
    });

    $('projectionTableBody').innerHTML = proj.map(function (r) {
      return '<tr class="border-b border-[#ECF0EE]">' +
        '<td class="py-2 pr-2 font-medium">' + esc(r.label) + '</td>' +
        '<td class="py-2 px-2 text-right text-emerald-700 tabular-nums money-val">' + formatBRL(r.income) + '</td>' +
        '<td class="py-2 px-2 text-right text-red-600 tabular-nums money-val">' + formatBRL(r.expense) + '</td>' +
        '<td class="py-2 px-2 text-right tabular-nums money-val ' + (r.net >= 0 ? 'text-[#1D7A58]' : 'text-red-600') + '">' + formatBRL(r.net) + '</td>' +
        '<td class="py-2 pl-2 text-right font-bold tabular-nums money-val ' + (r.projected >= 0 ? 'text-[#16221C]' : 'text-red-600') + '">' + formatBRL(r.projected) + '</td>' +
      '</tr>';
    }).join('');
  }

  function confirmPendingTx(txId) {
    var tx = appState.transactions.find(function (t) { return t.id === txId; });
    if (!tx) return;
    tx.status = 'confirmed';
    if (!isCardPayment(tx.payment)) {
      tx.paid = true;
      tx.paidAmount = Number(tx.amount || 0);
    }
    saveState(true);
    toast('Lançamento confirmado no saldo.', 'success');
    renderAll();
  }

  /* ------------------------ Lançamentos & Formulários --------------------- */
  function initDefaultFormValues() {
    var today = getTodayISO();
    $('cDate').value = today;
    $('ccPurchaseDate').value = today;
    $('lnDate').value = today;
    $('lnFirstDue').value = addMonthsISO(today, 1);
    $('invDate').value = today;
    $('simStart').value = getTodayYM();
    $('filterMonth').value = getTodayYM();
    updateCardDueSuggestion();
  }

  function populateSelects() {
    var userOpts = appState.users.map(function (u) {
      return '<option value="' + esc(u.id) + '">' + esc(u.name) + '</option>';
    }).join('');
    ['cUser', 'ccUser', 'lnUser', 'invUser', 'cardNewOwner'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.innerHTML = userOpts;
      if (currentUser) el.value = currentUser.id;
    });

    $('filterUser').innerHTML = '<option value="">Todos</option>' + userOpts;

    var cardOpts = appState.cards.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + ' (fecha dia ' + c.closeDay + ' / vence ' + c.dueDay + ')</option>';
    }).join('');
    $('ccCard').innerHTML = cardOpts || '<option value="">Cadastre um cartão em Ajustes</option>';
    $('filterCard').innerHTML = '<option value="">Todos</option>' + appState.cards.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>';
    }).join('');

    var groupOpts = appState.categories.map(function (g) {
      return '<option value="' + esc(g.group) + '">' + esc(g.group) + '</option>';
    }).join('');
    $('filterGroup').innerHTML = '<option value="">Todos</option>' + groupOpts;

    populateCategorySelect('cCategory', $('cType').value || 'expense');
    populateCategorySelect('ccCategory', 'expense');
    updateCardDueSuggestion();
  }

  function populateCategorySelect(selectId, typeFilter) {
    var el = $(selectId);
    if (!el) return;
    var groups = appState.categories.filter(function (g) {
      return !typeFilter || g.type === typeFilter;
    });
    el.innerHTML = groups.map(function (g) {
      return '<optgroup label="' + esc(g.group) + '">' +
        g.items.map(function (it) {
          var val = g.group + '|' + it.code + '|' + it.name;
          return '<option value="' + esc(val) + '">' + esc(it.code + ' — ' + it.name) + '</option>';
        }).join('') +
      '</optgroup>';
    }).join('');
  }

  function parseCategoryValue(val) {
    var parts = String(val || '').split('|');
    return {
      group: parts[0] || 'Outros',
      code: parts[1] || 'P4',
      subgroup: parts[2] || 'Outros'
    };
  }

  function updateCardDueSuggestion() {
    var cardId = $('ccCard').value;
    var pDate = $('ccPurchaseDate').value || getTodayISO();
    var card = appState.cards.find(function (c) { return c.id === cardId; });
    var hint = $('ccCycleHint');
    if (!card) {
      hint.classList.add('hidden');
      $('ccFirstDueMonth').value = pDate.slice(0, 7);
      return;
    }
    var suggested = suggestCardDueYM(pDate, card.closeDay);
    $('ccFirstDueMonth').value = suggested;
    var day = parseInt(pDate.split('-')[2], 10);
    hint.textContent = (day >= card.closeDay)
      ? 'Compra no dia/após fechamento (dia ' + card.closeDay + '): sugerida fatura de ' + ymLabel(suggested, false) + ' (vence dia ' + card.dueDay + ').'
      : 'Compra antes do fechamento (dia ' + card.closeDay + '): entra na fatura de ' + ymLabel(suggested, false) + ' (vence dia ' + card.dueDay + ').';
    hint.classList.remove('hidden');
  }

  function setLaunchMode(mode) {
    document.querySelectorAll('.mode-tab').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
    });
    var map = { common: 'formCommon', card: 'formCard', loan: 'formLoan', invest: 'formInvest' };
    Object.keys(map).forEach(function (k) {
      $(map[k]).classList.toggle('hidden', k !== mode);
    });
  }

  function attachScannedMeta(tx) {
    if (!pendingScannedDoc) return null;
    var doc = pendingScannedDoc;
    if (doc.accessKey) tx.nfceKey = doc.accessKey;
    if (doc.number) tx.nfceNumber = doc.number;
    if (doc.cnpj) tx.cnpj = doc.cnpj;
    if (doc.kind) tx.fiscalKind = doc.kind;
    if (Array.isArray(doc.items) && doc.items.length > 0) {
      tx.hasNfceItems = true;
      tx.nfceItemCount = doc.items.length;
      return doc.items;
    }
    return null;
  }

  function clearScannedDoc() {
    pendingScannedDoc = null;
    $('scannedDocBanner').classList.add('hidden');
  }

  /* ------------------------------- Extrato -------------------------------- */
  function getFilteredTransactions() {
    var m = $('filterMonth').value;
    var t = $('filterType').value;
    var g = $('filterGroup').value;
    var u = $('filterUser').value;
    var p = $('filterPayment').value;
    var c = $('filterCard').value;
    var ps = $('filterPaidStatus').value;
    var q = ($('filterSearch').value || '').trim().toLowerCase();

    return appState.transactions.filter(function (tx) {
      if (m && (!tx.date || tx.date.slice(0, 7) !== m)) return false;
      if (t && tx.type !== t) return false;
      if (g && tx.group !== g) return false;
      if (u && tx.userId !== u) return false;
      if (p && tx.payment !== p) return false;
      if (c && tx.cardId !== c) return false;
      if (ps === 'pending' && tx.status !== 'pending') return false;
      if (ps === 'paid' && !tx.paid) return false;
      if (ps === 'partial' && !(tx.paidAmount > 0 && !tx.paid)) return false;
      if (ps === 'open' && (tx.paid || tx.paidAmount > 0 || tx.status === 'pending')) return false;
      if (q) {
        var hay = [tx.description, tx.group, tx.subgroup, tx.code, tx.userName, tx.nfceNumber].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(function (a, b) {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return String(b.id).localeCompare(String(a.id));
    });
  }

  function renderExtrato() {
    var list = getFilteredTransactions();
    $('extratoCountBadge').textContent = String(list.length);

    var sumIn = 0, sumOut = 0, sumPaid = 0, sumOpen = 0;
    list.forEach(function (tx) {
      var amt = Number(tx.amount || 0);
      if (tx.type === 'income') sumIn += amt;
      else if (tx.type === 'expense') {
        sumOut += amt;
        var pAmt = tx.paid ? amt : Math.min(amt, Math.max(0, Number(tx.paidAmount || 0)));
        sumPaid += pAmt;
        sumOpen += Math.max(0, amt - pAmt);
      }
    });
    $('extSumIn').textContent = formatBRL(sumIn);
    $('extSumOut').textContent = formatBRL(sumOut);
    $('extSumPaid').textContent = formatBRL(sumPaid);
    $('extSumOpen').textContent = formatBRL(sumOpen);

    var container = $('extratoList');
    if (list.length === 0) {
      container.innerHTML = '<div class="card p-8 text-center text-sm text-[#5A6B62]">Nenhum lançamento encontrado para os filtros selecionados.</div>';
      return;
    }

    container.innerHTML = list.map(function (tx) {
      var amt = Number(tx.amount || 0);
      var pAmt = tx.paid ? amt : Math.max(0, Number(tx.paidAmount || 0));
      var rem = Math.max(0, amt - pAmt);
      var isExp = tx.type === 'expense';
      var isInc = tx.type === 'income';
      var isInv = tx.type === 'invest_deposit' || tx.type === 'invest_withdraw';

      var amtClass = isInc ? 'text-emerald-700' : (isInv ? 'text-indigo-700' : 'text-red-600');
      var sign = isInc || tx.type === 'invest_withdraw' ? '+' : '−';

      var payBadge = '';
      if (tx.status === 'pending') {
        payBadge = '<span class="badge badge-amber">Pendente</span>';
      } else if (isExp) {
        if (tx.paid) payBadge = '<span class="badge badge-green">Pago</span>';
        else if (pAmt > 0) payBadge = '<span class="badge badge-amber money-val">Parcial ' + formatBRL(pAmt) + '</span>';
        else payBadge = '<span class="badge badge-slate">Em aberto</span>';
      }

      var cardName = '';
      if (tx.cardId) {
        var cardObj = appState.cards.find(function (c) { return c.id === tx.cardId; });
        if (cardObj) cardName = cardObj.name;
      }

      var hasReceipt = Boolean(tx.hasNfceItems || tx.nfceKey || (nfceItemsCache[tx.id] && nfceItemsCache[tx.id].length > 0));
      var isExpanded = Boolean(expandedTxIds[tx.id]);

      var instBadge = (tx.installmentTotal && tx.installmentTotal > 1)
        ? '<span class="badge badge-blue">' + tx.installmentCurrent + '/' + tx.installmentTotal + '</span>'
        : '';

      var dateInfo = isCardPayment(tx.payment) && tx.purchaseDate
        ? 'Compra ' + formatDateBR(tx.purchaseDate) + ' • Venc. ' + formatDateBR(tx.date)
        : formatDateBR(tx.date);

      var drawerHtml = '';
      if (isExpanded) {
        var cached = nfceItemsCache[tx.id] || [];
        if (cached.length > 0) {
          drawerHtml = '<div class="nfce-drawer">' +
            '<div class="flex items-center justify-between mb-2 text-xs">' +
              '<span class="font-bold text-[#145B41]">Itens da nota (' + cached.length + ')</span>' +
              (tx.nfceNumber ? '<span class="text-[#5A6B62]">NFC-e/NF3e nº ' + esc(tx.nfceNumber) + '</span>' : '') +
            '</div>' +
            '<div class="overflow-x-auto"><table class="nfce-table">' +
              '<thead><tr><th>#</th><th>Produto</th><th class="text-right">Qtd</th><th class="text-right">Unit.</th><th class="text-right">Total</th></tr></thead>' +
              '<tbody>' + cached.map(function (it) {
                return '<tr>' +
                  '<td>' + esc(it.seq) + '</td>' +
                  '<td class="font-medium">' + esc(it.description) + '</td>' +
                  '<td class="text-right whitespace-nowrap">' + esc(it.qty) + ' ' + esc(it.unit || 'UN') + '</td>' +
                  '<td class="text-right whitespace-nowrap money-val">' + formatBRL(it.unitPrice) + '</td>' +
                  '<td class="text-right font-semibold whitespace-nowrap money-val">' + formatBRL(it.totalPrice) + '</td>' +
                '</tr>';
              }).join('') + '</tbody>' +
            '</table></div>' +
          '</div>';
        } else {
          drawerHtml = '<div class="nfce-drawer text-xs text-[#5A6B62]">Nenhum item detalhado encontrado localmente ou na aba <code>Itens_NFCe</code>.</div>';
        }
      }

      return '<article class="card overflow-hidden">' +
        '<div class="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">' +
          '<div class="min-w-0 space-y-1">' +
            '<div class="flex flex-wrap items-center gap-1.5">' +
              '<span class="font-semibold text-sm truncate">' + esc(tx.description) + '</span>' +
              instBadge + payBadge +
              (tx.isRecurring ? '<span class="badge badge-indigo">Recorrente</span>' : '') +
            '</div>' +
            '<div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5A6B62]">' +
              '<span>' + esc(dateInfo) + '</span>' +
              '<span>• ' + esc(tx.code || '') + ' ' + esc(tx.subgroup || tx.group) + '</span>' +
              '<span>• ' + esc(tx.payment) + (cardName ? ' (' + esc(cardName) + ')' : '') + '</span>' +
              '<span>• ' + esc(tx.userName || '') + '</span>' +
            '</div>' +
            (isExp && !tx.paid && pAmt > 0 ? '<p class="text-[11px] text-amber-700 money-val">Restam ' + formatBRL(rem) + ' de ' + formatBRL(amt) + '</p>' : '') +
          '</div>' +
          '<div class="flex items-center justify-between sm:justify-end gap-2 shrink-0">' +
            '<span class="font-display font-bold text-base tabular-nums money-val ' + amtClass + '">' + sign + ' ' + formatBRL(amt) + '</span>' +
            '<div class="flex items-center gap-0.5 no-print">' +
              (tx.status === 'pending' ? '<button type="button" class="icon-btn w-8 h-8 text-emerald-700" data-confirm-tx="' + esc(tx.id) + '" title="Confirmar"><i data-lucide="check-circle-2" class="w-4 h-4"></i></button>' : '') +
              (isExp ? '<button type="button" class="icon-btn w-8 h-8 ' + (tx.paid ? 'text-emerald-700' : 'text-amber-600') + '" data-partial-tx="' + esc(tx.id) + '" title="Pagamento / Parcial"><i data-lucide="wallet" class="w-4 h-4"></i></button>' : '') +
              (hasReceipt ? '<button type="button" class="icon-btn w-8 h-8 ' + (isExpanded ? 'active' : '') + '" data-toggle-nfce="' + esc(tx.id) + '" title="Ver itens da nota"><i data-lucide="receipt" class="w-4 h-4"></i></button>' : '') +
              '<button type="button" class="icon-btn w-8 h-8" data-edit-tx="' + esc(tx.id) + '" title="Editar"><i data-lucide="pencil" class="w-4 h-4"></i></button>' +
              '<button type="button" class="icon-btn w-8 h-8 text-red-600" data-del-tx="' + esc(tx.id) + '" title="Excluir"><i data-lucide="trash-2" class="w-4 h-4"></i></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        drawerHtml +
      '</article>';
    }).join('');

    // Wire action buttons
    container.querySelectorAll('[data-confirm-tx]').forEach(function (b) {
      b.addEventListener('click', function () { confirmPendingTx(b.getAttribute('data-confirm-tx')); });
    });
    container.querySelectorAll('[data-partial-tx]').forEach(function (b) {
      b.addEventListener('click', function () { openPartialPayModal(b.getAttribute('data-partial-tx')); });
    });
    container.querySelectorAll('[data-toggle-nfce]').forEach(function (b) {
      b.addEventListener('click', function () { toggleNfceDrawer(b.getAttribute('data-toggle-nfce')); });
    });
    container.querySelectorAll('[data-edit-tx]').forEach(function (b) {
      b.addEventListener('click', function () { openEditTxModal(b.getAttribute('data-edit-tx')); });
    });
    container.querySelectorAll('[data-del-tx]').forEach(function (b) {
      b.addEventListener('click', function () { requestDeleteTx(b.getAttribute('data-del-tx')); });
    });
  }

  async function toggleNfceDrawer(txId) {
    if (expandedTxIds[txId]) {
      delete expandedTxIds[txId];
      renderExtrato();
      refreshIcons();
      return;
    }
    expandedTxIds[txId] = true;
    var tx = appState.transactions.find(function (t) { return t.id === txId; });
    if (tx && (!nfceItemsCache[txId] || nfceItemsCache[txId].length === 0) && appState.scriptUrl && !isDemoMode) {
      toast('Carregando itens da planilha...', '');
      try {
        await fetchNfceItemsForTx(tx);
      } catch (e) {
        toast('Não foi possível buscar itens em Itens_NFCe.', 'warn');
      }
    }
    renderExtrato();
    refreshIcons();
  }

  /* -------------------------- Pagamento Parcial --------------------------- */
  function openPartialPayModal(txId) {
    var tx = appState.transactions.find(function (t) { return t.id === txId; });
    if (!tx) return;
    partialPayTxId = txId;
    var amt = Number(tx.amount || 0);
    var pAmt = tx.paid ? amt : Math.max(0, Number(tx.paidAmount || 0));
    $('partialPaySummary').innerHTML =
      '<p class="font-semibold">' + esc(tx.description) + '</p>' +
      '<p class="text-xs text-[#5A6B62]">Total: <strong>' + formatBRL(amt) + '</strong> • Restante: <strong>' + formatBRL(Math.max(0, amt - pAmt)) + '</strong></p>';
    $('partialPayInput').value = pAmt.toFixed(2);
    $('partialPayInput').max = String(amt);
    updatePartialPayBar(pAmt, amt);
    $('partialPayModal').classList.remove('hidden');
    refreshIcons();
  }

  function updatePartialPayBar(pAmt, total) {
    var pct = total > 0 ? Math.min(100, Math.round((pAmt / total) * 100)) : 0;
    $('partialPayBar').style.width = pct + '%';
  }

  /* ------------------------ Edição & Exclusão Série ----------------------- */
  function openEditTxModal(txId) {
    var tx = appState.transactions.find(function (t) { return t.id === txId; });
    if (!tx) return;
    $('editTxId').value = tx.id;
    $('editTxDate').value = tx.date;
    $('editTxAmount').value = Number(tx.amount || 0).toFixed(2);
    $('editTxDesc').value = tx.description || '';
    $('editTxStatus').value = tx.status || 'confirmed';

    var typeFilter = (tx.type === 'income') ? 'income' : (tx.type === 'expense' ? 'expense' : '');
    populateCategorySelect('editTxCategory', typeFilter);
    $('editTxCategory').value = tx.group + '|' + tx.code + '|' + tx.subgroup;

    $('editScopeWrap').classList.toggle('hidden', !tx.seriesId);
    $('editTxScope').value = 'one';
    $('editTxModal').classList.remove('hidden');
    refreshIcons();
  }

  function requestDeleteTx(txId) {
    var tx = appState.transactions.find(function (t) { return t.id === txId; });
    if (!tx) return;
    if (tx.seriesId) {
      deleteScopeTxId = txId;
      $('deleteScopeText').textContent = '"' + tx.description + '" faz parte de uma série. Qual escopo deseja excluir?';
      $('deleteScopeModal').classList.remove('hidden');
      refreshIcons();
      return;
    }
    if (!confirm('Excluir "' + tx.description + '" (' + formatBRL(tx.amount) + ')?')) return;
    appState.transactions = appState.transactions.filter(function (t) { return t.id !== txId; });
    if (tx.hasNfceItems) deleteNfceItemsFromCloud(txId);
    saveState(true);
    toast('Lançamento excluído.', 'success');
    renderAll();
  }

  function executeDeleteScope(scope) {
    var tx = appState.transactions.find(function (t) { return t.id === deleteScopeTxId; });
    $('deleteScopeModal').classList.add('hidden');
    if (!tx) return;

    var removedIds = [];
    if (scope === 'one') {
      removedIds.push(tx.id);
      appState.transactions = appState.transactions.filter(function (t) { return t.id !== tx.id; });
    } else if (scope === 'future') {
      appState.transactions = appState.transactions.filter(function (t) {
        var rm = (t.seriesId === tx.seriesId && t.date >= tx.date);
        if (rm) removedIds.push(t.id);
        return !rm;
      });
    } else {
      appState.transactions = appState.transactions.filter(function (t) {
        var rm = (t.seriesId === tx.seriesId);
        if (rm) removedIds.push(t.id);
        return !rm;
      });
    }
    removedIds.forEach(function (id) { deleteNfceItemsFromCloud(id); });
    saveState(true);
    toast(removedIds.length + ' lançamento(s) excluído(s).', 'success');
    renderAll();
  }

  /* ------------------------------ Simulador ------------------------------- */
  function renderSimulator() {
    var horizon = parseInt($('simHorizon').value || '12', 10);
    var startYm = getTodayYM();
    var realProj = computeProjection(appState, startYm, horizon);

    var scList = $('simScenarioList');
    if (simScenarios.length === 0) {
      scList.innerHTML = '<p class="text-xs text-[#5A6B62]">Nenhum cenário adicionado ainda. Use o formulário acima para simular compras, receitas extras ou cortes.</p>';
    } else {
      scList.innerHTML = simScenarios.map(function (s, idx) {
        var badge = s.kind === 'income' ? 'badge-green' : (s.kind === 'saving' ? 'badge-blue' : 'badge-red');
        var label = s.kind === 'income' ? 'Receita +' : (s.kind === 'saving' ? 'Corte +' : 'Gasto −');
        return '<div class="flex items-center justify-between gap-2 p-2.5 bg-[#F4F6F5] rounded-xl border border-[#DCE3DF] text-xs">' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<span class="badge ' + badge + '">' + label + '</span>' +
            '<span class="font-semibold">' + esc(s.title) + '</span>' +
            '<span class="text-[#5A6B62]">' + formatBRL(s.amount) + '/mês • ' + s.months + 'x a partir de ' + ymLabel(s.startYm, true) + '</span>' +
          '</div>' +
          '<button type="button" class="icon-btn w-7 h-7 text-red-600 no-print" data-rm-sim="' + idx + '"><i data-lucide="x" class="w-4 h-4"></i></button>' +
        '</div>';
      }).join('');
      scList.querySelectorAll('[data-rm-sim]').forEach(function (b) {
        b.addEventListener('click', function () {
          simScenarios.splice(parseInt(b.getAttribute('data-rm-sim'), 10), 1);
          saveSimScenarios();
          renderSimulator();
          refreshIcons();
        });
      });
    }

    var cumulativeDelta = 0;
    var simRows = realProj.map(function (r) {
      var impact = 0;
      simScenarios.forEach(function (s) {
        var endYm = addMonthsYM(s.startYm, s.months - 1);
        if (r.ym >= s.startYm && r.ym <= endYm) {
          impact += (s.kind === 'expense') ? -Number(s.amount) : Number(s.amount);
        }
      });
      cumulativeDelta += impact;
      return {
        label: r.label,
        real: r.projected,
        impact: impact,
        simulated: r.projected + cumulativeDelta
      };
    });

    if (window.Chart) {
      if (charts.sim) charts.sim.destroy();
      charts.sim = new Chart($('chartSim'), {
        type: 'line',
        data: {
          labels: simRows.map(function (r) { return r.label; }),
          datasets: [
            { label: 'Saldo Real', data: simRows.map(function (r) { return r.real; }), borderColor: '#64748B', borderDash: [5, 5], tension: 0.25, borderWidth: 2 },
            { label: 'Saldo Simulado', data: simRows.map(function (r) { return r.simulated; }), borderColor: '#1D7A58', backgroundColor: 'rgba(29, 122, 88, 0.10)', fill: true, tension: 0.25, borderWidth: 2.5 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } }
        }
      });
    }

    $('simTableBody').innerHTML = simRows.map(function (r) {
      return '<tr class="border-b border-[#ECF0EE]">' +
        '<td class="py-2 pr-2 font-medium">' + esc(r.label) + '</td>' +
        '<td class="py-2 px-2 text-right tabular-nums money-val">' + formatBRL(r.real) + '</td>' +
        '<td class="py-2 px-2 text-right tabular-nums money-val ' + (r.impact > 0 ? 'text-emerald-700' : (r.impact < 0 ? 'text-red-600' : 'text-[#5A6B62]')) + '">' + formatBRL(r.impact) + '</td>' +
        '<td class="py-2 pl-2 text-right font-bold tabular-nums money-val ' + (r.simulated >= 0 ? 'text-[#1D7A58]' : 'text-red-600') + '">' + formatBRL(r.simulated) + '</td>' +
      '</tr>';
    }).join('');
  }

  /* ---------------------------- Configurações ----------------------------- */
  function renderConfig() {
    var admin = isCurrentUserAdmin();

    // Usuários
    $('cfgMemberReadonlyNotice').classList.toggle('hidden', admin);
    $('cfgAddUserForm').classList.toggle('hidden', !admin);
    $('cfgResetWrap').classList.toggle('hidden', !admin);

    $('cfgUsersList').innerHTML = appState.users.map(function (u) {
      var canRemove = admin && currentUser && u.id !== currentUser.id;
      return '<div class="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#F4F6F5] rounded-xl border border-[#DCE3DF]">' +
        '<div class="flex items-center gap-2.5">' +
          '<span class="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold" style="background:' + esc(u.color) + '">' + esc(u.name.slice(0, 2).toUpperCase()) + '</span>' +
          '<div>' +
            '<p class="text-sm font-semibold">' + esc(u.name) + ' ' + (u.isAdmin ? '<span class="badge badge-green">Admin</span>' : '<span class="badge badge-slate">Membro</span>') + '</p>' +
            '<p class="text-[11px] text-[#5A6B62] money-val">Inicial Conta: ' + formatBRL(u.initBank) + ' • Carteira: ' + formatBRL(u.initWallet) + '</p>' +
          '</div>' +
        '</div>' +
        (canRemove ? '<button type="button" class="icon-btn w-8 h-8 text-red-600" data-rm-user="' + esc(u.id) + '" title="Remover usuário"><i data-lucide="trash-2" class="w-4 h-4"></i></button>' : '') +
      '</div>';
    }).join('');

    $('cfgUsersList').querySelectorAll('[data-rm-user]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!isCurrentUserAdmin()) return;
        var uid = b.getAttribute('data-rm-user');
        if (uid === currentUser.id) return;
        if (!confirm('Remover este usuário da lista?')) return;
        appState.users = appState.users.filter(function (u) { return u.id !== uid; });
        saveState(true);
        populateSelects();
        renderConfig();
        refreshIcons();
      });
    });

    // Cartões
    $('cfgCardsList').innerHTML = appState.cards.length === 0
      ? '<p class="text-xs text-[#5A6B62]">Nenhum cartão cadastrado.</p>'
      : appState.cards.map(function (c) {
        var used = computeCardUsage(appState, c.id);
        var pct = c.limit > 0 ? Math.min(100, Math.round((used / c.limit) * 100)) : 0;
        var owner = appState.users.find(function (u) { return u.id === c.ownerId; });
        var barColor = pct >= 85 ? 'bg-red-500' : (pct >= 60 ? 'bg-amber-500' : 'bg-[#1D7A58]');
        return '<div class="p-3 bg-[#F4F6F5] rounded-xl border border-[#DCE3DF] space-y-1.5">' +
          '<div class="flex items-center justify-between">' +
            '<div>' +
              '<p class="text-sm font-bold">' + esc(c.name) + ' <span class="text-xs font-normal text-[#5A6B62]">(' + esc(owner ? owner.name : '—') + ')</span></p>' +
              '<p class="text-[11px] text-[#5A6B62]">Fecha dia ' + c.closeDay + ' • Vence dia ' + c.dueDay + '</p>' +
            '</div>' +
            '<button type="button" class="icon-btn w-7 h-7 text-red-600" data-rm-card="' + esc(c.id) + '" title="Remover cartão"><i data-lucide="trash-2" class="w-4 h-4"></i></button>' +
          '</div>' +
          '<div class="progress-track"><div class="progress-fill ' + barColor + '" style="width:' + pct + '%"></div></div>' +
          '<p class="text-[11px] text-[#5A6B62] money-val">Usado: <strong>' + formatBRL(used) + '</strong> de ' + formatBRL(c.limit) + ' (' + pct + '%)</p>' +
        '</div>';
      }).join('');

    $('cfgCardsList').querySelectorAll('[data-rm-card]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!confirm('Remover este cartão?')) return;
        var cid = b.getAttribute('data-rm-card');
        appState.cards = appState.cards.filter(function (c) { return c.id !== cid; });
        saveState(true);
        populateSelects();
        renderConfig();
        refreshIcons();
      });
    });

    // Notificações
    $('notifPermStatus').textContent = ('Notification' in window) ? Notification.permission : 'não suportado';

    // Sync
    $('cfgScriptUrl').value = appState.scriptUrl || '';
    var basePage = window.location.origin + window.location.pathname;
    $('cfgMagicLink').value = appState.scriptUrl
      ? (basePage + '?api=' + encodeURIComponent(appState.scriptUrl))
      : '';

    // Categorias
    $('cfgCategoriesList').innerHTML = appState.categories.map(function (g, gIdx) {
      return '<div class="p-2.5 bg-[#F4F6F5] rounded-xl border border-[#DCE3DF] space-y-1.5">' +
        '<div class="flex items-center justify-between text-xs">' +
          '<span class="font-bold">' + esc(g.group) + '</span>' +
          '<span class="badge ' + (g.type === 'income' ? 'badge-green' : 'badge-slate') + '">' + (g.type === 'income' ? 'Receita' : 'Despesa') + '</span>' +
        '</div>' +
        '<div class="flex flex-wrap gap-1.5">' +
          g.items.map(function (it, iIdx) {
            return '<span class="inline-flex items-center gap-1 text-[11px] bg-white border border-[#DCE3DF] px-2 py-0.5 rounded-full">' +
              esc(it.code + ' ' + it.name) +
              '<button type="button" class="text-red-500 hover:text-red-700 font-bold" data-rm-cat="' + gIdx + ':' + iIdx + '" title="Remover">&times;</button>' +
            '</span>';
          }).join('') +
        '</div>' +
      '</div>';
    }).join('');

    $('cfgCategoriesList').querySelectorAll('[data-rm-cat]').forEach(function (b) {
      b.addEventListener('click', function () {
        var parts = b.getAttribute('data-rm-cat').split(':');
        var gIdx = parseInt(parts[0], 10);
        var iIdx = parseInt(parts[1], 10);
        appState.categories[gIdx].items.splice(iIdx, 1);
        if (appState.categories[gIdx].items.length === 0) {
          appState.categories.splice(gIdx, 1);
        }
        saveState(true);
        populateSelects();
        renderConfig();
        refreshIcons();
      });
    });
  }

  /* ------------------------------ Scanner UI ------------------------------ */
  function openScannerModal() {
    $('scannerModal').classList.remove('hidden');
    $('scanResultBox').classList.add('hidden');
    $('scanManualInput').value = '';
    refreshIcons();
  }

  async function closeScannerModal() {
    if (window.NFCeScanner) await window.NFCeScanner.stopCamera();
    $('btnStartCamera').classList.remove('hidden');
    $('btnStopCamera').classList.add('hidden');
    $('scannerModal').classList.add('hidden');
  }

  async function processScanInput(raw) {
    var box = $('scanResultBox');
    box.classList.remove('hidden');
    box.innerHTML = '<p class="text-[#5A6B62]">Analisando código...</p>';

    var det = window.NFCeScanner.detectCodeType(raw);

    if (det.type === 'pix' && det.parsed) {
      var p = det.parsed;
      var cat = window.NFCeScanner.suggestCategory(p.merchantName + ' ' + p.description, appState.categories);
      box.innerHTML =
        '<div class="flex items-center justify-between"><span class="badge badge-green">PIX EMV BR Code</span>' +
        (p.crcValid === false ? '<span class="badge badge-red">CRC inválido</span>' : (p.crcValid ? '<span class="badge badge-green">CRC OK</span>' : '')) + '</div>' +
        '<p><strong>Recebedor:</strong> ' + esc(p.merchantName) + (p.merchantCity ? ' (' + esc(p.merchantCity) + ')' : '') + '</p>' +
        '<p><strong>Valor:</strong> ' + (p.amount > 0 ? formatBRL(p.amount) : 'Em aberto / dinâmico') + '</p>' +
        (p.pixKey ? '<p class="truncate"><strong>Chave:</strong> ' + esc(p.pixKey) + '</p>' : '') +
        (p.txid ? '<p><strong>TXID:</strong> ' + esc(p.txid) + '</p>' : '') +
        '<button type="button" id="btnApplyScanResult" class="btn btn-primary btn-sm w-full mt-2">Aplicar no Lançamento</button>';
      $('btnApplyScanResult').onclick = function () {
        applyDocToForm({
          mode: 'common', payment: 'DB', date: getTodayISO(),
          amount: p.amount || '', description: p.merchantName, cat: cat
        });
      };
      return;
    }

    if (det.type === 'boleto_bank' && det.parsed) {
      var b = det.parsed;
      box.innerHTML =
        '<span class="badge badge-blue">Boleto Bancário FEBRABAN</span>' +
        '<p><strong>Banco:</strong> ' + esc(b.bankCode + ' — ' + b.bankName) + '</p>' +
        '<p><strong>Vencimento:</strong> ' + (b.dueDate ? formatDateBR(b.dueDate) : 'Sem vencimento') + '</p>' +
        '<p><strong>Valor:</strong> ' + formatBRL(b.amount) + '</p>' +
        '<button type="button" id="btnApplyScanResult" class="btn btn-primary btn-sm w-full mt-2">Aplicar no Lançamento</button>';
      $('btnApplyScanResult').onclick = function () {
        applyDocToForm({
          mode: 'common', payment: 'DB', date: b.dueDate || getTodayISO(),
          amount: b.amount || '', description: 'Boleto ' + b.bankName
        });
      };
      return;
    }

    if (det.type === 'boleto_concessionaria' && det.parsed) {
      var bc = det.parsed;
      var bcCat = window.NFCeScanner.suggestCategory(bc.segmentLabel, appState.categories);
      box.innerHTML =
        '<span class="badge badge-indigo">Concessionária / Arrecadação</span>' +
        '<p><strong>Segmento:</strong> ' + esc(bc.segmentLabel) + '</p>' +
        '<p><strong>Valor:</strong> ' + (bc.isRealValue ? formatBRL(bc.amount) : 'Valor de referência (informe manualmente)') + '</p>' +
        '<button type="button" id="btnApplyScanResult" class="btn btn-primary btn-sm w-full mt-2">Aplicar no Lançamento</button>';
      $('btnApplyScanResult').onclick = function () {
        applyDocToForm({
          mode: 'common', payment: 'DB', date: getTodayISO(),
          amount: bc.isRealValue ? bc.amount : '', description: bc.segmentLabel, cat: bcCat
        });
      };
      return;
    }

    if (det.type === 'nfce_html' || det.type === 'nf3e_html') {
      var parsedHtml = window.NFCeScanner.parseFiscalHtml(det.raw, '');
      renderFiscalPreview(parsedHtml, box);
      return;
    }

    if (det.type === 'nfce_url' || det.type === 'nf3e_url') {
      box.innerHTML = '<p class="text-[#5A6B62]">Consultando SEFAZ via Google Apps Script...</p>';
      try {
        var res = await window.NFCeScanner.fetchViaBackend(appState.scriptUrl, det.url);
        if (res.ok && res.parsed) {
          renderFiscalPreview(res.parsed, box);
          return;
        }
        var fallbackInfo = det.keyInfo || {};
        box.innerHTML =
          '<span class="badge badge-amber">Consulta automática indisponível</span>' +
          '<p>' + esc(res.error || (res.blocked ? 'A SEFAZ retornou CAPTCHA/bloqueio.' : 'Não foi possível ler o HTML automaticamente.')) + '</p>' +
          (fallbackInfo.accessKey ? '<p><strong>Chave:</strong> ' + esc(fallbackInfo.accessKey) + '<br><strong>UF/Nº:</strong> ' + esc(fallbackInfo.uf + ' / ' + fallbackInfo.number) + '<br><strong>CNPJ:</strong> ' + esc(fallbackInfo.cnpj) + '</p>' : '') +
          '<p class="text-[11px] text-[#5A6B62]">Dica: você pode abrir a URL no navegador, copiar o código-fonte HTML e colar aqui, ou aplicar os metadados da chave.</p>' +
          '<button type="button" id="btnApplyScanResult" class="btn btn-primary btn-sm w-full mt-2">Aplicar metadados da chave</button>';
        $('btnApplyScanResult').onclick = function () {
          applyDocToForm({
            mode: 'common', payment: 'DB', date: getTodayISO(),
            description: (det.type === 'nf3e_url' ? 'NF3e Energia ' : 'NFC-e ') + (fallbackInfo.number || ''),
            doc: { kind: det.type === 'nf3e_url' ? 'nf3e' : 'nfce', accessKey: fallbackInfo.accessKey || '', number: fallbackInfo.number || '', cnpj: fallbackInfo.cnpj || '', items: [] }
          });
        };
      } catch (err) {
        box.innerHTML = '<p class="text-red-600">Erro: ' + esc(err.message) + '</p>';
      }
      return;
    }

    if (det.type === 'access_key_44' && det.keyInfo) {
      var ki = det.keyInfo;
      box.innerHTML =
        '<span class="badge badge-blue">Chave Fiscal (' + esc(ki.kind.toUpperCase()) + ')</span>' +
        '<p><strong>UF:</strong> ' + esc(ki.uf) + ' • <strong>Série/Nº:</strong> ' + esc(ki.series + '/' + ki.number) + '</p>' +
        '<p><strong>CNPJ:</strong> ' + esc(ki.cnpj) + '</p>' +
        '<button type="button" id="btnApplyScanResult" class="btn btn-primary btn-sm w-full mt-2">Aplicar no Lançamento</button>';
      $('btnApplyScanResult').onclick = function () {
        applyDocToForm({
          mode: 'common', payment: 'DB', date: getTodayISO(),
          description: ki.kind.toUpperCase() + ' nº ' + ki.number,
          doc: { kind: ki.kind, accessKey: ki.accessKey, number: ki.number, cnpj: ki.cnpj, items: [] }
        });
      };
      return;
    }

    box.innerHTML = '<p class="text-amber-700">Formato não reconhecido. Cole uma URL SEFAZ (NFC-e/NF3e), chave de 44 dígitos, PIX Copia e Cola, linha digitável FEBRABAN (47/48 dígitos) ou o HTML da nota.</p>';
  }

  function renderFiscalPreview(doc, box) {
    var cat = window.NFCeScanner.suggestCategory((doc.issuerName || '') + ' ' + doc.kind, appState.categories);
    var previewRows = (doc.items || []).slice(0, 5).map(function (it) {
      return '<li>' + esc(it.qty) + ' ' + esc(it.unit) + ' × ' + esc(it.description) + ' — <strong>' + formatBRL(it.totalPrice) + '</strong></li>';
    }).join('');
    var more = (doc.items && doc.items.length > 5) ? '<li>... e mais ' + (doc.items.length - 5) + ' item(ns)</li>' : '';

    box.innerHTML =
      '<div class="flex items-center justify-between">' +
        '<span class="badge badge-green">' + (doc.kind === 'nf3e' ? 'NF3e Energia' : 'NFC-e') + ' lida com sucesso!</span>' +
        '<span class="font-bold">' + formatBRL(doc.total) + '</span>' +
      '</div>' +
      '<p><strong>Emitente:</strong> ' + esc(doc.issuerName || 'Não identificado') + '</p>' +
      (doc.emissionDate ? '<p><strong>Emissão:</strong> ' + formatDateBR(doc.emissionDate) + '</p>' : '') +
      (doc.items && doc.items.length ? '<ul class="list-disc list-inside text-[11px] space-y-0.5 text-[#334155]">' + previewRows + more + '</ul>' : '') +
      '<button type="button" id="btnApplyScanResult" class="btn btn-primary btn-sm w-full mt-2">Aplicar no Lançamento (' + (doc.items ? doc.items.length : 0) + ' itens)</button>';

    $('btnApplyScanResult').onclick = function () {
      var mode = (doc.paymentMethod === 'CC' && appState.cards.length > 0) ? 'card' : 'common';
      applyDocToForm({
        mode: mode,
        payment: doc.paymentMethod || 'DB',
        date: doc.dueDate || doc.emissionDate || getTodayISO(),
        amount: doc.total || '',
        description: doc.issuerName || (doc.kind.toUpperCase() + ' ' + (doc.number || '')),
        cat: cat,
        doc: doc
      });
    };
  }

  function applyDocToForm(cfg) {
    closeScannerModal();
    switchTab('lancar');
    setLaunchMode(cfg.mode || 'common');

    if (cfg.mode === 'card') {
      $('ccAmount').value = cfg.amount || '';
      $('ccPurchaseDate').value = cfg.date || getTodayISO();
      $('ccDesc').value = cfg.description || '';
      if (cfg.cat) $('ccCategory').value = cfg.cat.group + '|' + cfg.cat.code + '|' + cfg.cat.subgroup;
      updateCardDueSuggestion();
    } else {
      $('cType').value = 'expense';
      populateCategorySelect('cCategory', 'expense');
      $('cAmount').value = cfg.amount || '';
      $('cDate').value = cfg.date || getTodayISO();
      $('cPayment').value = (cfg.payment === 'PIX' ? 'DB' : (cfg.payment || 'DB'));
      $('cDesc').value = cfg.description || '';
      if (cfg.cat) $('cCategory').value = cfg.cat.group + '|' + cfg.cat.code + '|' + cfg.cat.subgroup;
    }

    if (cfg.doc) {
      pendingScannedDoc = cfg.doc;
      $('scannedDocBanner').classList.remove('hidden');
      $('scannedDocTitle').textContent = (cfg.doc.kind === 'nf3e' ? 'NF3e vinculada' : 'NFC-e vinculada') +
        (cfg.doc.number ? (' — Nº ' + cfg.doc.number) : '');
      $('scannedDocMeta').textContent = (cfg.doc.items ? cfg.doc.items.length : 0) +
        ' item(ns) serão salvos automaticamente na aba Itens_NFCe ao confirmar.';
    }
    toast('Dados preenchidos! Confira e toque em Salvar.', 'success');
  }

  /* --------------------------- Bind de Eventos ---------------------------- */
  function bindEvents() {
    // Login & Onboarding
    $('btnOpenConnectSheet').addEventListener('click', function () {
      $('connectSheetInline').classList.remove('hidden');
    });
    $('btnCancelConnectSheet').addEventListener('click', function () {
      $('connectSheetInline').classList.add('hidden');
    });
    $('btnPullExistingSheet').addEventListener('click', async function () {
      var url = $('onboardScriptUrl').value.trim();
      if (!url) return toast('Cole a URL /exec do Apps Script.', 'warn');
      appState.scriptUrl = url;
      await pullFromCloud(false, url);
    });

    $('onboardForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var pin = $('onboardPin').value.trim();
      if (!/^\d{6}$/.test(pin)) return toast('O PIN deve ter exatamente 6 dígitos numéricos.', 'error');
      var user = {
        id: genId('u'),
        name: $('onboardName').value.trim(),
        pin: pin,
        color: $('onboardColor').value || '#1D7A58',
        initBank: Number($('onboardInitBank').value || 0),
        initWallet: Number($('onboardInitWallet').value || 0),
        isAdmin: true
      };
      appState.users.push(user);
      saveState(true);
      toast('Administrador criado!', 'success');
      loginAs(user);
    });

    $('btnChangeUser').addEventListener('click', hidePinPanel);
    document.querySelectorAll('[data-pin-digit]').forEach(function (btn) {
      btn.addEventListener('click', function () { enterPinDigit(btn.getAttribute('data-pin-digit')); });
    });
    $('btnPinClear').addEventListener('click', function () { pinBuffer = ''; updatePinDots(); });
    $('btnPinBackspace').addEventListener('click', function () { pinBuffer = pinBuffer.slice(0, -1); updatePinDots(); });

    $('btnEnterDemo').addEventListener('click', function () {
      isDemoMode = true;
      appState = loadLocalState(true);
      loginAs(appState.users[0]);
      toast('Você está no Modo Demo (dados fictícios isolados).', 'warn');
    });

    // Guide modals
    ['btnOpenGuideLogin', 'btnOpenGuideCfg'].forEach(function (id) {
      $(id).addEventListener('click', function () { $('guideModal').classList.remove('hidden'); refreshIcons(); });
    });
    ['btnCloseGuide', 'btnCloseGuideFooter'].forEach(function (id) {
      $(id).addEventListener('click', function () { $('guideModal').classList.add('hidden'); });
    });

    // Header actions
    $('btnHeaderSync').addEventListener('click', function () {
      if (isDemoMode) return toast('Modo Demo não sincroniza com a nuvem.', 'warn');
      if (!appState.scriptUrl) return switchTab('config');
      pullFromCloud(false);
    });
    $('btnHeaderScan').addEventListener('click', openScannerModal);
    $('btnLaunchScan').addEventListener('click', openScannerModal);
    $('btnHeaderPrivacy').addEventListener('click', function () {
      var active = document.body.classList.toggle('privacy-mode');
      try { localStorage.setItem(PRIVACY_KEY, active ? '1' : '0'); } catch (e) {}
    });
    $('btnHeaderLogout').addEventListener('click', function () {
      if (syncTimer) clearInterval(syncTimer);
      currentUser = null;
      if (isDemoMode) {
        isDemoMode = false;
        appState = loadLocalState(false);
      }
      hidePinPanel();
      renderLogin();
    });
    $('btnHeaderNotifications').addEventListener('click', openNotificationsModal);
    $('btnViewAllPending').addEventListener('click', openNotificationsModal);
    $('btnCloseNotifModal').addEventListener('click', function () { $('notifModal').classList.add('hidden'); });

    // Nav tabs
    document.querySelectorAll('.nav-item').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });

    // Dashboard month controls
    $('btnPrevMonth').addEventListener('click', function () { dashYearMonth = addMonthsYM(dashYearMonth, -1); renderDashboard(); refreshIcons(); });
    $('btnNextMonth').addEventListener('click', function () { dashYearMonth = addMonthsYM(dashYearMonth, 1); renderDashboard(); refreshIcons(); });
    $('btnTodayMonth').addEventListener('click', function () { dashYearMonth = getTodayYM(); renderDashboard(); refreshIcons(); });

    // Launch mode tabs
    document.querySelectorAll('.mode-tab').forEach(function (b) {
      b.addEventListener('click', function () { setLaunchMode(b.getAttribute('data-mode')); });
    });
    $('btnClearScannedDoc').addEventListener('click', clearScannedDoc);
    $('cType').addEventListener('change', function () { populateCategorySelect('cCategory', $('cType').value); });
    $('cPaid').addEventListener('change', function () {
      $('cPaidPartialWrap').classList.toggle('hidden', $('cPaid').checked);
    });
    $('cRecurring').addEventListener('change', function () {
      $('cRecurringOpts').classList.toggle('hidden', !$('cRecurring').checked);
    });
    $('ccCard').addEventListener('change', updateCardDueSuggestion);
    $('ccPurchaseDate').addEventListener('change', updateCardDueSuggestion);

    // Form 1: Comum / Recorrente
    $('formCommon').addEventListener('submit', function (e) {
      e.preventDefault();
      var type = $('cType').value;
      var amount = Number($('cAmount').value || 0);
      var date = $('cDate').value;
      var cat = parseCategoryValue($('cCategory').value);
      var payment = $('cPayment').value;
      var userId = $('cUser').value;
      var user = appState.users.find(function (u) { return u.id === userId; }) || currentUser;
      var desc = $('cDesc').value.trim();
      var isRec = $('cRecurring').checked;
      var postMode = $('cPostMode').value;
      var months = isRec ? Math.min(24, Math.max(2, parseInt($('cRecMonths').value || '12', 10))) : 1;
      var seriesId = isRec ? genId('s') : null;
      var paidFull = $('cPaid').checked;
      var paidVal = paidFull ? amount : Math.min(amount, Math.max(0, Number($('cPaidAmount').value || 0)));

      var firstTx = null;
      var attachedItems = null;

      for (var i = 0; i < months; i++) {
        var txDate = (i === 0) ? date : addMonthsISO(date, i, parseInt(date.split('-')[2], 10));
        var isFirst = (i === 0);
        var status = (isRec && postMode === 'confirm' && (!isFirst || !paidFull)) ? 'pending' : 'confirmed';
        var tx = {
          id: genId('tx'),
          date: txDate,
          dueDay: parseInt(txDate.split('-')[2], 10),
          userId: user.id,
          userName: user.name,
          type: type,
          code: cat.code,
          group: cat.group,
          subgroup: cat.subgroup,
          payment: payment,
          amount: amount,
          installmentCurrent: 1,
          installmentTotal: 1,
          description: desc,
          isRecurring: isRec,
          seriesId: seriesId,
          postMode: isRec ? postMode : undefined,
          status: status,
          paid: isFirst ? (paidFull || paidVal >= amount) : false,
          paidAmount: isFirst ? Number(paidVal.toFixed(2)) : 0
        };
        if (isFirst) {
          firstTx = tx;
          attachedItems = attachScannedMeta(tx);
        }
        appState.transactions.push(tx);
      }

      saveState(true);
      if (firstTx && attachedItems) pushNfceItemsToCloud(firstTx, attachedItems);
      clearScannedDoc();
      $('formCommon').reset();
      $('cDate').value = getTodayISO();
      $('cPaid').checked = true;
      $('cPaidPartialWrap').classList.add('hidden');
      $('cRecurringOpts').classList.add('hidden');
      populateCategorySelect('cCategory', 'expense');
      toast(isRec ? (months + ' lançamentos recorrentes criados!') : 'Lançamento salvo!', 'success');
      switchTab('extrato');
    });

    // Form 2: Cartão
    $('formCard').addEventListener('submit', function (e) {
      e.preventDefault();
      var cardId = $('ccCard').value;
      var card = appState.cards.find(function (c) { return c.id === cardId; });
      if (!card) return toast('Cadastre um cartão em Configurações primeiro.', 'warn');
      var user = appState.users.find(function (u) { return u.id === $('ccUser').value; }) || currentUser;
      var cat = parseCategoryValue($('ccCategory').value);
      var rawAmt = Number($('ccAmount').value || 0);
      var instCur = Math.max(1, parseInt($('ccInstCurrent').value || '1', 10));
      var instTot = Math.max(instCur, parseInt($('ccInstTotal').value || '1', 10));
      var perInst = ($('ccValueMode').value === 'total') ? Number((rawAmt / instTot).toFixed(2)) : rawAmt;
      var purchaseDate = $('ccPurchaseDate').value;
      var firstYm = $('ccFirstDueMonth').value;
      var desc = $('ccDesc').value.trim();
      var seriesId = instTot > 1 ? genId('s_cc') : null;

      var firstTx = null;
      var attachedItems = null;
      var count = instTot - instCur + 1;
      for (var i = 0; i < count; i++) {
        var cur = instCur + i;
        var ym = addMonthsYM(firstYm, i);
        var maxD = new Date(parseInt(ym.split('-')[0], 10), parseInt(ym.split('-')[1], 10), 0).getDate();
        var dDay = Math.min(card.dueDay, maxD);
        var dueIso = ym + '-' + String(dDay).padStart(2, '0');
        var tx = {
          id: genId('tx_cc'),
          date: dueIso,
          purchaseDate: purchaseDate,
          dueDay: dDay,
          userId: user.id,
          userName: user.name,
          type: 'expense',
          code: cat.code,
          group: cat.group,
          subgroup: cat.subgroup,
          payment: instTot > 1 ? 'PC' : 'CC',
          cardId: card.id,
          amount: perInst,
          installmentCurrent: cur,
          installmentTotal: instTot,
          description: desc,
          seriesId: seriesId,
          status: 'confirmed',
          paid: false,
          paidAmount: 0
        };
        if (i === 0) {
          firstTx = tx;
          attachedItems = attachScannedMeta(tx);
        }
        appState.transactions.push(tx);
      }

      saveState(true);
      if (firstTx && attachedItems) pushNfceItemsToCloud(firstTx, attachedItems);
      clearScannedDoc();
      $('formCard').reset();
      $('ccPurchaseDate').value = getTodayISO();
      $('ccInstCurrent').value = '1';
      $('ccInstTotal').value = '1';
      updateCardDueSuggestion();
      toast(count > 1 ? (count + ' parcela(s) lançada(s) no cartão!') : 'Compra registrada no cartão!', 'success');
      switchTab('extrato');
    });

    // Form 3: Empréstimo
    $('formLoan').addEventListener('submit', function (e) {
      e.preventDefault();
      var principal = Number($('lnPrincipal').value || 0);
      var instAmt = Number($('lnInstAmount').value || 0);
      var count = Math.max(1, parseInt($('lnCount').value || '1', 10));
      var date = $('lnDate').value;
      var firstDue = $('lnFirstDue').value;
      var user = appState.users.find(function (u) { return u.id === $('lnUser').value; }) || currentUser;
      var desc = $('lnDesc').value.trim();
      var seriesId = genId('s_ln');

      appState.transactions.push({
        id: genId('tx_ln_in'),
        date: date,
        dueDay: parseInt(date.split('-')[2], 10),
        userId: user.id,
        userName: user.name,
        type: 'income',
        code: 'R6',
        group: 'Receita',
        subgroup: 'Outras Receitas',
        payment: 'DP',
        amount: principal,
        description: desc + ' (crédito)',
        isLoan: true,
        seriesId: seriesId,
        status: 'confirmed',
        paid: true,
        paidAmount: principal
      });

      for (var i = 0; i < count; i++) {
        var dueIso = addMonthsISO(firstDue, i, parseInt(firstDue.split('-')[2], 10));
        appState.transactions.push({
          id: genId('tx_ln'),
          date: dueIso,
          dueDay: parseInt(dueIso.split('-')[2], 10),
          userId: user.id,
          userName: user.name,
          type: 'expense',
          code: 'F1',
          group: 'Financeiro',
          subgroup: 'Empréstimos',
          payment: 'DB',
          amount: instAmt,
          installmentCurrent: i + 1,
          installmentTotal: count,
          description: desc,
          isLoan: true,
          seriesId: seriesId,
          status: 'pending',
          paid: false,
          paidAmount: 0
        });
      }

      saveState(true);
      $('formLoan').reset();
      initDefaultFormValues();
      toast('Empréstimo registrado com ' + count + ' parcela(s).', 'success');
      switchTab('extrato');
    });

    // Form 4: Investimento
    $('formInvest').addEventListener('submit', function (e) {
      e.preventDefault();
      var invType = $('invType').value;
      var amount = Number($('invAmount').value || 0);
      var source = $('invSource').value;
      var date = $('invDate').value;
      var user = appState.users.find(function (u) { return u.id === $('invUser').value; }) || currentUser;
      var desc = $('invDesc').value.trim();

      appState.transactions.push({
        id: genId('tx_inv'),
        date: date,
        dueDay: parseInt(date.split('-')[2], 10),
        userId: user.id,
        userName: user.name,
        type: invType,
        code: invType === 'invest_deposit' ? 'INV+' : 'INV-',
        group: 'Investimentos',
        subgroup: invType === 'invest_deposit' ? 'Aporte' : 'Resgate',
        payment: source,
        amount: amount,
        description: desc,
        status: 'confirmed',
        paid: true,
        paidAmount: amount
      });

      saveState(true);
      $('formInvest').reset();
      $('invDate').value = getTodayISO();
      toast('Movimentação de investimento salva (isolada de R/D).', 'success');
      switchTab('dashboard');
    });

    // Extrato filters
    $('btnToggleFilters').addEventListener('click', function () {
      $('extratoFiltersPanel').classList.toggle('open');
    });
    ['filterMonth', 'filterType', 'filterGroup', 'filterUser', 'filterPayment', 'filterCard', 'filterPaidStatus'].forEach(function (id) {
      $(id).addEventListener('change', function () { renderExtrato(); refreshIcons(); });
    });
    $('filterSearch').addEventListener('input', function () { renderExtrato(); refreshIcons(); });
    $('btnClearFilters').addEventListener('click', function () {
      ['filterMonth', 'filterType', 'filterGroup', 'filterUser', 'filterPayment', 'filterCard', 'filterPaidStatus', 'filterSearch'].forEach(function (id) {
        $(id).value = '';
      });
      renderExtrato();
      refreshIcons();
    });
    $('btnPrintExtrato').addEventListener('click', function () { window.print(); });

    // Simulator
    $('simHorizon').addEventListener('change', renderSimulator);
    $('btnPrintSim').addEventListener('click', function () { window.print(); });
    $('simForm').addEventListener('submit', function (e) {
      e.preventDefault();
      simScenarios.push({
        title: $('simTitle').value.trim(),
        kind: $('simKind').value,
        amount: Number($('simAmount').value || 0),
        startYm: $('simStart').value || getTodayYM(),
        months: Math.max(1, parseInt($('simMonths').value || '1', 10))
      });
      saveSimScenarios();
      $('simForm').reset();
      $('simStart').value = getTodayYM();
      $('simMonths').value = '6';
      renderSimulator();
      refreshIcons();
    });

    // Config accordions
    document.querySelectorAll('.accordion-header').forEach(function (hdr) {
      hdr.addEventListener('click', function () {
        hdr.parentElement.classList.toggle('open');
      });
    });

    // Add User (Admin only)
    $('cfgAddUserForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!isCurrentUserAdmin()) return toast('Apenas Admin pode adicionar usuários.', 'error');
      var pin = $('uNewPin').value.trim();
      if (!/^\d{6}$/.test(pin)) return toast('PIN deve ter 6 dígitos.', 'error');
      appState.users.push({
        id: genId('u'),
        name: $('uNewName').value.trim(),
        pin: pin,
        initBank: Number($('uNewBank').value || 0),
        initWallet: Number($('uNewWallet').value || 0),
        color: $('uNewColor').value || '#0284C7',
        isAdmin: $('uNewAdmin').checked
      });
      saveState(true);
      $('cfgAddUserForm').reset();
      populateSelects();
      renderConfig();
      refreshIcons();
      toast('Usuário adicionado!', 'success');
    });

    // Add Card
    $('cfgAddCardForm').addEventListener('submit', function (e) {
      e.preventDefault();
      appState.cards.push({
        id: genId('cc'),
        name: $('cardNewName').value.trim(),
        ownerId: $('cardNewOwner').value,
        limit: Number($('cardNewLimit').value || 0),
        closeDay: Math.min(31, Math.max(1, parseInt($('cardNewClose').value || '1', 10))),
        dueDay: Math.min(31, Math.max(1, parseInt($('cardNewDue').value || '10', 10)))
      });
      saveState(true);
      $('cfgAddCardForm').reset();
      populateSelects();
      renderConfig();
      refreshIcons();
      toast('Cartão adicionado!', 'success');
    });

    // Notifications
    $('btnRequestNotif').addEventListener('click', async function () {
      if (!('Notification' in window)) return toast('Navegador sem suporte a notificações.', 'warn');
      await Notification.requestPermission();
      renderConfig();
    });
    $('btnTestNotif').addEventListener('click', function () {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('Orçamento Familiar', { body: 'Notificações ativadas com sucesso!', icon: './icon-192.png' });
      } else {
        toast('Permita notificações primeiro.', 'warn');
      }
    });

    // Cloud Sync Config
    $('btnSaveScriptUrl').addEventListener('click', async function () {
      var url = $('cfgScriptUrl').value.trim();
      appState.scriptUrl = url;
      saveState(false);
      if (!url) {
        setSyncStatus('offline', 'Local');
        renderConfig();
        return toast('URL removida (modo local).', 'warn');
      }
      try {
        var pong = await pingCloud(url);
        if (pong.ok) {
          toast('Conectado ao Apps Script ' + (pong.version || '') + '!', 'success');
          updateSyncInfoLabel(pong);
          setSyncStatus('synced', 'Conectado');
          renderConfig();
        } else {
          toast('Erro no ping: ' + (pong.error || 'resposta inválida'), 'error');
        }
      } catch (err) {
        toast('Falha ao conectar: ' + err.message, 'error');
      }
    });
    $('btnForcePull').addEventListener('click', function () { pullFromCloud(false); });
    $('btnForcePush').addEventListener('click', function () { pushToCloud(); });
    $('btnCopyMagicLink').addEventListener('click', async function () {
      var val = $('cfgMagicLink').value;
      if (!val) return toast('Salve a URL /exec primeiro.', 'warn');
      try {
        await navigator.clipboard.writeText(val);
        toast('Link mágico copiado!', 'success');
      } catch (e) {
        $('cfgMagicLink').select();
        toast('Selecione e copie o link manualmente.', 'warn');
      }
    });

    // Categories
    $('cfgAddCatForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var type = $('catNewType').value;
      var groupName = $('catNewGroup').value.trim();
      var code = $('catNewCode').value.trim().toUpperCase();
      var subName = $('catNewName').value.trim();
      var grp = appState.categories.find(function (g) { return g.group.toLowerCase() === groupName.toLowerCase() && g.type === type; });
      if (!grp) {
        grp = { group: groupName, type: type, items: [] };
        appState.categories.push(grp);
      }
      grp.items.push({ code: code, name: subName });
      saveState(true);
      $('cfgAddCatForm').reset();
      populateSelects();
      renderConfig();
      refreshIcons();
      toast('Subcategoria adicionada!', 'success');
    });

    // Export / Import JSON
    $('btnExportJson').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'orcamento-familiar-backup-' + getTodayISO() + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });
    $('inputImportJson').addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(reader.result);
          appState = normalizeState(parsed);
          saveState(true);
          populateSelects();
          renderAll();
          toast('Backup JSON importado com sucesso!', 'success');
        } catch (err) {
          toast('JSON inválido: ' + err.message, 'error');
        }
      };
      reader.readAsText(file);
    });

    // Reset with 5s double confirmation (Admin only)
    $('btnResetAll').addEventListener('click', function () {
      if (!isCurrentUserAdmin()) return toast('Apenas Admin pode resetar.', 'error');
      var btn = $('btnResetAll');
      if (resetCountdown === 0) {
        resetCountdown = 5;
        btn.disabled = true;
        btn.textContent = 'Aguarde 5s...';
        resetTimer = setInterval(function () {
          resetCountdown--;
          if (resetCountdown > 0) {
            btn.textContent = 'Aguarde ' + resetCountdown + 's...';
          } else {
            clearInterval(resetTimer);
            btn.disabled = false;
            btn.textContent = 'CONFIRMAR RESET TOTAL';
            resetCountdown = -1;
          }
        }, 1000);
        return;
      }
      if (resetCountdown === -1) {
        if (!confirm('Tem certeza absoluta? Isso apagará todos os dados locais.')) return;
        appState = createEmptyState();
        nfceItemsCache = {};
        saveNfceCache();
        localStorage.removeItem(isDemoMode ? DEMO_KEY : STORAGE_KEY);
        resetCountdown = 0;
        currentUser = null;
        renderLogin();
        toast('Dados apagados.', 'warn');
      }
    });

    // Scanner modal events
    $('btnCloseScanner').addEventListener('click', closeScannerModal);
    $('btnStartCamera').addEventListener('click', async function () {
      try {
        $('btnStartCamera').classList.add('hidden');
        $('btnStopCamera').classList.remove('hidden');
        await window.NFCeScanner.startCamera('qrReaderRegion', async function (decoded) {
          await window.NFCeScanner.stopCamera();
          $('btnStartCamera').classList.remove('hidden');
          $('btnStopCamera').classList.add('hidden');
          $('scanManualInput').value = decoded;
          processScanInput(decoded);
        }, function (err) {
          toast('Erro na câmera: ' + (err.message || err), 'error');
          $('btnStartCamera').classList.remove('hidden');
          $('btnStopCamera').classList.add('hidden');
        });
      } catch (err) {
        toast('Câmera não disponível: ' + (err.message || err), 'warn');
      }
    });
    $('btnStopCamera').addEventListener('click', async function () {
      await window.NFCeScanner.stopCamera();
      $('btnStartCamera').classList.remove('hidden');
      $('btnStopCamera').classList.add('hidden');
    });
    $('inputScanImage').addEventListener('change', async function (e) {
      var file = e.target.files[0];
      if (!file) return;
      try {
        var decoded = await window.NFCeScanner.scanImageFile(file, 'qrFileRegion');
        $('scanManualInput').value = decoded;
        processScanInput(decoded);
      } catch (err) {
        toast('Não foi possível ler QR/código na imagem.', 'warn');
      }
    });
    $('btnAnalyzeScan').addEventListener('click', function () {
      var raw = $('scanManualInput').value.trim();
      if (!raw) return toast('Cole um código ou URL primeiro.', 'warn');
      processScanInput(raw);
    });

    // Partial Pay Modal
    $('btnClosePartialModal').addEventListener('click', function () { $('partialPayModal').classList.add('hidden'); });
    $('partialPayInput').addEventListener('input', function () {
      var tx = appState.transactions.find(function (t) { return t.id === partialPayTxId; });
      if (tx) updatePartialPayBar(Number($('partialPayInput').value || 0), Number(tx.amount || 0));
    });
    document.querySelectorAll('[data-pay-pct]').forEach(function (b) {
      b.addEventListener('click', function () {
        var tx = appState.transactions.find(function (t) { return t.id === partialPayTxId; });
        if (!tx) return;
        var val = Number(tx.amount || 0) * parseFloat(b.getAttribute('data-pay-pct'));
        $('partialPayInput').value = val.toFixed(2);
        updatePartialPayBar(val, Number(tx.amount || 0));
      });
    });
    $('btnSavePartialPay').addEventListener('click', function () {
      var tx = appState.transactions.find(function (t) { return t.id === partialPayTxId; });
      if (!tx) return;
      var amt = Number(tx.amount || 0);
      var pVal = Math.min(amt, Math.max(0, Number($('partialPayInput').value || 0)));
      tx.paidAmount = Number(pVal.toFixed(2));
      tx.paid = (pVal >= amt - 0.009);
      if (tx.paid && tx.status === 'pending') tx.status = 'confirmed';
      saveState(true);
      $('partialPayModal').classList.add('hidden');
      toast(tx.paid ? 'Marcado como pago!' : 'Pagamento parcial registrado.', 'success');
      renderAll();
    });

    // Edit Modal
    $('btnCloseEditTx').addEventListener('click', function () { $('editTxModal').classList.add('hidden'); });
    $('editTxForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var txId = $('editTxId').value;
      var tx = appState.transactions.find(function (t) { return t.id === txId; });
      if (!tx) return;
      var newAmt = Number($('editTxAmount').value || tx.amount);
      var newDate = $('editTxDate').value;
      var newDesc = $('editTxDesc').value.trim();
      var newStatus = $('editTxStatus').value;
      var cat = parseCategoryValue($('editTxCategory').value);
      var scope = tx.seriesId ? $('editTxScope').value : 'one';

      var targets = appState.transactions.filter(function (t) {
        if (scope === 'one') return t.id === tx.id;
        if (scope === 'future') return t.seriesId === tx.seriesId && t.date >= tx.date;
        return t.seriesId === tx.seriesId;
      });
      targets.forEach(function (t) {
        t.amount = newAmt;
        t.description = newDesc;
        t.status = newStatus;
        if (t.type === 'income' || t.type === 'expense') {
          t.group = cat.group;
          t.code = cat.code;
          t.subgroup = cat.subgroup;
        }
        if (scope === 'one') t.date = newDate;
        if (t.paid) t.paidAmount = newAmt;
      });
      saveState(true);
      $('editTxModal').classList.add('hidden');
      toast('Alterações salvas (' + targets.length + ').', 'success');
      renderAll();
    });

    // Delete Scope Modal
    $('btnCloseDeleteScope').addEventListener('click', function () { $('deleteScopeModal').classList.add('hidden'); });
    document.querySelectorAll('[data-del-scope]').forEach(function (b) {
      b.addEventListener('click', function () { executeDeleteScope(b.getAttribute('data-del-scope')); });
    });

    // PWA Install prompt
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      $('btnInstallPwa').classList.remove('hidden');
    });
    $('btnInstallPwa').addEventListener('click', async function () {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      $('btnInstallPwa').classList.add('hidden');
    });

    // Online/Offline listener
    window.addEventListener('online', function () {
      if (appState.scriptUrl && !isDemoMode) pullFromCloud(true);
    });
    window.addEventListener('offline', function () {
      if (!isDemoMode) setSyncStatus('offline', 'Offline');
    });
  }

  function openNotificationsModal() {
    var items = getAllPending(appState);
    var box = $('notifModalList');
    if (items.length === 0) {
      box.innerHTML = '<p class="text-sm text-[#5A6B62] text-center py-6">Nenhum lançamento pendente!</p>';
    } else {
      var today = getTodayISO();
      box.innerHTML = items.map(function (tx) {
        var overdue = tx.date <= today;
        return '<div class="flex items-center justify-between gap-2 p-3 rounded-xl border ' + (overdue ? 'bg-[#FFFBEB] border-[#FDE68A]' : 'bg-[#F4F6F5] border-[#DCE3DF]') + ' text-xs">' +
          '<div>' +
            '<p class="font-semibold">' + esc(tx.description) + (overdue ? ' <span class="badge badge-red ml-1">Vencido/Hoje</span>' : '') + '</p>' +
            '<p class="text-[#5A6B62]">' + formatDateBR(tx.date) + ' • <span class="money-val">' + formatBRL(tx.amount) + '</span> • ' + esc(tx.userName || '') + '</p>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-sm shrink-0" data-notif-confirm="' + esc(tx.id) + '">Confirmar</button>' +
        '</div>';
      }).join('');
      box.querySelectorAll('[data-notif-confirm]').forEach(function (b) {
        b.addEventListener('click', function () {
          confirmPendingTx(b.getAttribute('data-notif-confirm'));
          openNotificationsModal();
        });
      });
    }
    $('notifModal').classList.remove('hidden');
    refreshIcons();
  }

  /* ---------------------------- Bootstrap --------------------------------- */
  async function init() {
    if (localStorage.getItem(PRIVACY_KEY) === '1') {
      document.body.classList.add('privacy-mode');
    }

    // Registra Service Worker
    if ('serviceWorker' in navigator && /^https?:$/i.test(window.location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }

    var params = new URLSearchParams(window.location.search);
    var apiParam = params.get('api');
    var demoParam = params.get('demo');

    bindEvents();

    if (demoParam === '1') {
      isDemoMode = true;
      appState = loadLocalState(true);
      loginAs(appState.users[0]);
      return;
    }

    appState = loadLocalState(false);

    if (apiParam && /^https:\/\/script\.google\.com\//i.test(apiParam)) {
      appState.scriptUrl = apiParam;
      saveState(false);
      await pullFromCloud(false, apiParam);
    }

    renderLogin();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
