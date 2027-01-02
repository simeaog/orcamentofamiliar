// ==================== CÓDIGO GOOGLE APPS SCRIPT (CARREGADO DE ./Code.gs) ====================
const CODE_GS_FALLBACK = '// Não foi possível carregar ./Code.gs automaticamente. Abra o arquivo Code.gs no repositório e cole no Apps Script.';

// ==================== CONSTANTES DO ORÇAMENTO ====================
const PAYMENT_METHODS = [
  { code: 'DP', label: 'DP — Depósito (Entrada)', type: 'income' },
  { code: 'RD', label: 'RD — Recibo em dinheiro (Entrada)', type: 'income' },
  { code: 'DB', label: 'DB — Débito (Saída)', type: 'expense' },
  { code: 'DI', label: 'DI — Dinheiro (Saída)', type: 'expense' },
  { code: 'CC', label: 'CC — Cartão de Crédito (Saída)', type: 'expense' },
  { code: 'PC', label: 'PC — Parcelamento Cartão (Saída)', type: 'expense' },
  { code: 'TR', label: 'TR — Transferência / PIX (Saída)', type: 'expense' },
  { code: 'SQ', label: 'SQ — Saque (Saída)', type: 'expense' },
  { code: 'CH', label: 'CH — Cheque (Saída)', type: 'expense' }
];

const DEFAULT_CATEGORIES = [
  { group: 'Receita', type: 'income', items: [
    { code: 'R1', name: 'Salário / Adiantamento' }, { code: 'R2', name: 'Férias' },
    { code: 'R3', name: '13º salário' }, { code: 'R4', name: 'Aposentadoria' },
    { code: 'R5', name: 'Receita extra (aluguel, restituição IR)' }, { code: 'R6', name: 'Outras Receitas' }
  ]},
  { group: 'Alimentação', type: 'expense', items: [
    { code: 'A1', name: 'Supermercado' }, { code: 'A2', name: 'Feira / Sacolão' },
    { code: 'A3', name: 'Padaria' }, { code: 'A4', name: 'Refeição fora de casa' },
    { code: 'A5', name: 'Outros' }
  ]},
  { group: 'Moradia', type: 'expense', items: [
    { code: 'M1', name: 'Prestação / Aluguel' }, { code: 'M2', name: 'Condomínio' },
    { code: 'M3', name: 'Consumo de água' }, { code: 'M4', name: 'Limpeza' },
    { code: 'M5', name: 'Energia Elétrica' }, { code: 'M6', name: 'Gás' },
    { code: 'M7', name: 'IPTU' }, { code: 'M8', name: 'Decoração da casa' },
    { code: 'M9', name: 'Manutenção / Reforma' }, { code: 'M10', name: 'Celular' },
    { code: 'M11', name: 'Telefone fixo' }, { code: 'M12', name: 'Internet / TV' }
  ]},
  { group: 'Educação', type: 'expense', items: [
    { code: 'E1', name: 'Matrícula / Mensalidade' }, { code: 'E2', name: 'Material Escolar' },
    { code: 'E3', name: 'Outros cursos' }, { code: 'E4', name: 'Transporte escolar' }
  ]},
  { group: 'Animal de Estimação', type: 'expense', items: [
    { code: 'C1', name: 'Ração' }, { code: 'C2', name: 'Banho / Tosa' },
    { code: 'C3', name: 'Veterinário / medicamento' }, { code: 'C4', name: 'Outros' }
  ]},
  { group: 'Saúde', type: 'expense', items: [
    { code: 'S1', name: 'Plano de saúde' }, { code: 'S2', name: 'Medicamentos' },
    { code: 'S3', name: 'Dentista' }, { code: 'S4', name: 'Terapia / Psicólogo' },
    { code: 'S5', name: 'Médicos / Exames fora do plano' }, { code: 'S6', name: 'Academia / Estético' }
  ]},
  { group: 'Transporte', type: 'expense', items: [
    { code: 'T1', name: 'Ônibus / Metrô' }, { code: 'T2', name: 'Táxi / Uber' },
    { code: 'T3', name: 'Combustível' }, { code: 'T4', name: 'Estacionamento' },
    { code: 'T5', name: 'Seguro Auto' }, { code: 'T6', name: 'Manutenção / Lavagem / Óleo' },
    { code: 'T7', name: 'Licenciamento' }, { code: 'T8', name: 'Pedágio' }, { code: 'T9', name: 'IPVA' }
  ]},
  { group: 'Pessoais', type: 'expense', items: [
    { code: 'P1', name: 'Vestuário / Calçados' }, { code: 'P2', name: 'Cabeleireiro / Higiene' },
    { code: 'P3', name: 'Presentes' }, { code: 'P4', name: 'Outros' }
  ]},
  { group: 'Lazer', type: 'expense', items: [
    { code: 'L1', name: 'Cinema / Teatro / Shows' }, { code: 'L2', name: 'Livros / Revistas' },
    { code: 'L3', name: 'Clube / Parques' }, { code: 'L4', name: 'Viagens' },
    { code: 'L5', name: 'Restaurantes / Bares / Festas' }
  ]},
  { group: 'Serviços Financeiros', type: 'expense', items: [
    { code: 'F1', name: 'Empréstimos' }, { code: 'F2', name: 'Seguros' },
    { code: 'F3', name: 'Previdência privada' }, { code: 'F4', name: 'Juros Cheque Especial' },
    { code: 'F5', name: 'Tarifas bancárias' }, { code: 'F6', name: 'Financiamento de veículo' },
    { code: 'F7', name: 'Pagamento fatura cartão' }, { code: 'F8', name: 'IR a pagar' },
    { code: 'F9', name: 'Saque' }
  ]}
];

const STORAGE_KEY = 'orcamento_familiar_v3';
const LAST_USER_KEY = 'orcamento_familiar_last_user';
const READ_NOTIFS_KEY = 'orcamento_familiar_read_notifs';
const SENT_NOTIFS_KEY = 'orcamento_familiar_sent_notifs';

let appState = loadState();
let currentUser = null;
let activeTab = 'dashboard';
let selectedAvatarUser = null;
let pinBuffer = '';
let regularType = 'expense';
let investOp = 'deposit';
let syncTimerId = null;
let isPulling = false;
let isPushing = false;
let lastCloudSig = '';
let simItems = [];
let simLoanFirstMonthTouched = false;
let pendingSeriesTx = null;
let confirmCallback = null;
let editingTxType = 'expense';
let charts = { incExp: null, groups: null, sim: null, proj: null };
let openInvoiceAccordions = new Set();
let payInvoiceCtx = { cardId: null, month: null, mode: 'invoice' };

// Avatar SVG minimalista neutro reutilizável
function userAvatarSVG(sizeClass = 'w-6 h-6') {
  return `<svg class="${sizeClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!parsed.categories || !parsed.categories.length) {
        parsed.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
      }
      parsed.users = Array.isArray(parsed.users) ? parsed.users : [];
      parsed.cards = Array.isArray(parsed.cards) ? parsed.cards : [];
      parsed.transactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];
      parsed.nfceMemory = (parsed.nfceMemory && typeof parsed.nfceMemory === 'object') ? parsed.nfceMemory : {};
      parsed.updatedAt = Number(parsed.updatedAt || 0);
      return parsed;
    }
  } catch (e) {}
  return {
    scriptUrl: '',
    users: [],
    cards: [],
    categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
    transactions: [],
    nfceMemory: {},
    updatedAt: 0
  };
}

function saveState(sync = false, touch = true) {
  if (touch) appState.updatedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  } catch (err) {
    console.warn('localStorage quota exceeded:', err);
    if (document.getElementById('toast-container')) {
      showToast('Memória local cheia. Exporte um backup e mantenha a nuvem sincronizada.', 'error');
    }
  }
  lastCloudSig = getStateSignature(appState);
  if (sync && appState.scriptUrl) pushToCloud(true);
}

// ==================== UTILITÁRIOS ====================
function formatBRL(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function getCurrentMonthStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addMonths(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const names = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  return `${names[m - 1]}/${String(y).slice(2)}`;
}
function makeDateInMonth(monthStr, day) {
  const [y, m] = monthStr.split('-').map(Number);
  const maxDay = new Date(y, m, 0).getDate();
  const dd = Math.min(Math.max(1, Number(day || 1)), maxDay);
  return `${monthStr}-${String(dd).padStart(2, '0')}`;
}
function showToast(msg, type = 'success') {
  const c = document.getElementById('toast-container');
  const cls = type === 'error' ? 'bg-rose-600' : type === 'info' ? 'bg-sky-600' : 'bg-slate-900';
  const el = document.createElement('div');
  el.className = `${cls} text-white px-4 py-2.5 rounded-2xl shadow-lg text-xs font-bold fade-in`;
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function isInvestTx(t) {
  return !!(t && (t.type === 'invest_deposit' || t.type === 'invest_withdraw'));
}
function isInternalTransfer(t) {
  return !!(t && t.payment === 'SQ');
}
function isCardPurchase(t) {
  return !!(t && t.type === 'expense' && (t.payment === 'CC' || t.payment === 'PC'));
}
function isCardBillPayment(t) {
  return !!(t && t.type === 'expense' && (t.code === 'F7' || t.isCardPayment));
}
function getTxTotalCents(t) {
  return Math.max(0, Math.round(Number((t && t.amount) || 0) * 100));
}
function getTxPaidCents(t) {
  if (!isCardPurchase(t)) return 0;
  const tot = getTxTotalCents(t);
  if (t.paid) return tot;
  return Math.min(tot, Math.max(0, Math.round(Number(t.paidAmount || 0) * 100)));
}
function getTxRemainingCents(t) {
  if (!isCardPurchase(t)) return 0;
  return Math.max(0, getTxTotalCents(t) - getTxPaidCents(t));
}
function daysInMonthStr(monthStr) {
  const [y, m] = String(monthStr || getCurrentMonthStr()).split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}
function addDaysToDateStr(dateStr, deltaDays) {
  const [y, m, d] = String(dateStr || getTodayStr()).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + Number(deltaDays || 0));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
function daysDiffFromToday(dateStr) {
  const today = getTodayStr().split('-').map(Number);
  const target = String(dateStr || getTodayStr()).split('-').map(Number);
  const d1 = new Date(today[0], today[1] - 1, today[2]);
  const d2 = new Date(target[0], target[1] - 1, target[2]);
  return Math.round((d2 - d1) / 86400000);
}
function getCardLimitInfo(card) {
  if (!card) {
    return { baseLimit: 0, manualGuaranteed: 0, linkedGuaranteed: 0, guaranteedLimit: 0, totalLimit: 0, used: 0, available: 0, overLimit: 0, pct: 0 };
  }
  const baseCents = Math.max(0, Math.round(Number(card.limit || 0) * 100));
  const manualGuarCents = Math.max(0, Math.round(Number(card.guaranteedLimit || 0) * 100));
  const linkedGuarCents = (appState.transactions || [])
    .filter(t => isInvestTx(t) && t.guaranteedCardId === card.id)
    .reduce((sum, t) => {
      const c = Math.round(Number(t.amount || 0) * 100);
      return sum + (t.type === 'invest_deposit' ? c : -c);
    }, 0);
  const guaranteedCents = Math.max(0, manualGuarCents + linkedGuarCents);
  const totalCents = baseCents + guaranteedCents;
  const usedCents = (appState.transactions || [])
    .filter(t => isCardPurchase(t) && t.cardId === card.id && !t.paid)
    .reduce((sum, t) => sum + getTxRemainingCents(t), 0);
  return {
    baseLimit: baseCents / 100,
    manualGuaranteed: manualGuarCents / 100,
    linkedGuaranteed: linkedGuarCents / 100,
    guaranteedLimit: guaranteedCents / 100,
    totalLimit: totalCents / 100,
    used: usedCents / 100,
    available: Math.max(0, totalCents - usedCents) / 100,
    overLimit: Math.max(0, usedCents - totalCents) / 100,
    pct: totalCents > 0 ? Math.min(100, Math.round((usedCents / totalCents) * 100)) : (usedCents > 0 ? 100 : 0)
  };
}
function getCardInvoiceItems(cardId, invoiceMonth) {
  return (appState.transactions || []).filter(t =>
    isCardPurchase(t) &&
    (cardId === '__no_card__' ? !t.cardId : t.cardId === cardId) &&
    (t.date || '').slice(0, 7) === invoiceMonth
  );
}
function getInvoiceStats(items, card, invoiceMonth) {
  const totalCents = items.reduce((s, t) => s + getTxTotalCents(t), 0);
  const paidCents = items.reduce((s, t) => s + getTxPaidCents(t), 0);
  const remainingCents = Math.max(0, totalCents - paidCents);
  const dueDate = card
    ? makeDateInMonth(invoiceMonth, card.dueDay || 10)
    : (items[0] ? items[0].date : makeDateInMonth(invoiceMonth, 10));
  const today = getTodayStr();
  let status = 'empty';
  let label = 'Sem compras';
  let badgeCls = 'bg-slate-100 text-slate-600';
  if (totalCents > 0) {
    if (remainingCents === 0) {
      status = 'paid';
      label = 'Paga';
      badgeCls = 'bg-emerald-100 text-emerald-800';
    } else if (dueDate < today) {
      status = 'overdue';
      label = paidCents > 0 ? 'Parcial / Atrasada' : 'Atrasada';
      badgeCls = 'bg-rose-100 text-rose-800';
    } else if (paidCents > 0) {
      status = 'partial';
      label = 'Parcial';
      badgeCls = 'bg-amber-100 text-amber-800';
    } else {
      status = 'open';
      label = 'Em aberto';
      badgeCls = 'bg-sky-100 text-sky-800';
    }
  }
  return {
    total: totalCents / 100,
    paid: paidCents / 100,
    remaining: remainingCents / 100,
    totalCents,
    paidCents,
    remainingCents,
    dueDate,
    status,
    label,
    badgeCls,
    countCC: items.filter(t => t.payment === 'CC').length,
    countPC: items.filter(t => t.payment === 'PC').length
  };
}
function getAllCardInvoiceBuckets() {
  const map = new Map();
  (appState.transactions || []).forEach(t => {
    if (!isCardPurchase(t)) return;
    const cKey = t.cardId || '__no_card__';
    const mKey = (t.date || '').slice(0, 7);
    if (!mKey) return;
    const k = `${cKey}::${mKey}`;
    if (!map.has(k)) map.set(k, { key: k, cardId: cKey, month: mKey, items: [] });
    map.get(k).items.push(t);
  });
  return Array.from(map.values()).map(b => {
    const card = b.cardId === '__no_card__' ? null : (appState.cards || []).find(c => c.id === b.cardId);
    return { ...b, card, stats: getInvoiceStats(b.items, card, b.month) };
  });
}
function populateGuaranteedCardDropdown(selectId, selectedVal = '') {
  const el = document.getElementById(selectId);
  if (!el) return;
  el.innerHTML = '<option value="">Nenhum (investimento comum)</option>' +
    (appState.cards || []).map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (Limite base: ${formatBRL(c.limit)})</option>`).join('');
  el.value = (selectedVal && (appState.cards || []).some(c => c.id === selectedVal)) ? selectedVal : '';
}
function monthDiff(startMonth, targetMonth) {
  const [sy, sm] = String(startMonth || '').split('-').map(Number);
  const [ty, tm] = String(targetMonth || '').split('-').map(Number);
  if (!sy || !sm || !ty || !tm) return -9999;
  return (ty - sy) * 12 + (tm - sm);
}
function splitCents(totalReais, parts) {
  const safeParts = Math.max(1, parseInt(parts || 1, 10));
  const totalCents = Math.round(Number(totalReais || 0) * 100);
  const baseCents = Math.floor(totalCents / safeParts);
  const remainderCents = totalCents - (baseCents * safeParts);
  return { baseCents, remainderCents };
}
function getStateSignature(state) {
  if (!state) return '';
  return JSON.stringify({
    u: state.users || [],
    c: state.cards || [],
    cat: state.categories || [],
    t: state.transactions || [],
    nfce: state.nfceMemory || {},
    at: Number(state.updatedAt || 0)
  });
}
function sanitizeIncomingState(data, fallbackScriptUrl) {
  return {
    scriptUrl: fallbackScriptUrl,
    users: Array.isArray(data.users) ? data.users : [],
    cards: Array.isArray(data.cards) ? data.cards : [],
    categories: Array.isArray(data.categories) && data.categories.length
      ? data.categories
      : JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    nfceMemory: (data.nfceMemory && typeof data.nfceMemory === 'object') ? data.nfceMemory : {},
    updatedAt: Number(data.updatedAt || 0)
  };
}
function openConfirmModal({ title = 'Confirmar ação', message = '', confirmLabel = 'Confirmar', danger = true, onConfirm }) {
  confirmCallback = typeof onConfirm === 'function' ? onConfirm : null;
  document.getElementById('confirm-modal-title').textContent = title;
  document.getElementById('confirm-modal-msg').textContent = message;
  const btn = document.getElementById('confirm-modal-btn');
  btn.textContent = confirmLabel;
  btn.className = danger
    ? 'flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold'
    : 'flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold';
  document.getElementById('modal-confirm').classList.remove('hidden');
  lucide.createIcons();
}
function closeConfirmModal() {
  confirmCallback = null;
  document.getElementById('modal-confirm').classList.add('hidden');
}
function executeConfirmModal() {
  const cb = confirmCallback;
  closeConfirmModal();
  if (cb) cb();
}
function copyTextToClipboard(text, successMsg) {
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(successMsg);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(fallback);
  } else {
    fallback();
  }
}

// ==================== LINK MÁGICO (?api=...) ====================
async function checkMagicLinkOnBoot() {
  const params = new URLSearchParams(window.location.search);
  const apiParam = params.get('api');
  if (!apiParam) {
    renderLoginView();
    return;
  }

  const decodedUrl = decodeURIComponent(apiParam).trim();
  if (!decodedUrl.startsWith('http')) {
    renderLoginView();
    return;
  }

  appState.scriptUrl = decodedUrl;
  saveState(false);
  updateCloudBadge();

  const banner = document.getElementById('magic-link-banner');
  const msg = document.getElementById('magic-link-msg');
  banner.classList.remove('hidden');
  msg.textContent = 'Conectando automaticamente à planilha da família...';
  lucide.createIcons();

  try {
    const res = await fetch(`${decodedUrl}?action=load`);
    const json = await res.json();
    if (json.ok && json.data) {
      appState = sanitizeIncomingState(json.data, decodedUrl);
      saveState(false, false);
      msg.textContent = 'Planilha conectada e dados sincronizados!';
      banner.className = 'mb-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2';
      showToast('Planilha sincronizada pelo link de convite!');
      setTimeout(() => banner.classList.add('hidden'), 3500);
    } else {
      msg.textContent = 'Planilha conectada! Nenhum usuário encontrado ainda — crie o primeiro abaixo.';
      banner.className = 'mb-4 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-2';
    }
  } catch (err) {
    msg.textContent = 'URL salva, mas não foi possível carregar agora. Verifique sua conexão.';
    banner.className = 'mb-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2';
  }

  renderLoginView();
}

// ==================== LOGIN, ONBOARDING & AVATARES MINIMALISTAS ====================
function renderLoginView() {
  document.getElementById('login-onboarding-view').classList.add('hidden');
  document.getElementById('login-pin-view').classList.add('hidden');
  if (appState.users.length === 0) {
    showOnboardingView(false);
  } else {
    document.getElementById('login-avatars-view').classList.remove('hidden');
    const lastId = localStorage.getItem(LAST_USER_KEY);
    const grid = document.getElementById('avatars-grid');
    grid.innerHTML = appState.users.map(u => {
      const isLast = u.id === lastId;
      return `
        <button data-uid="${escapeHtml(u.id)}" onclick="selectAvatar(this.dataset.uid)" class="relative p-4 rounded-2xl border-2 ${isLast ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white'} hover:border-brand-500 transition-all flex flex-col items-center gap-2">
          ${isLast ? '<span class="absolute -top-2 px-2 py-0.5 rounded-full bg-brand-600 text-white text-[9px] font-bold">Último acesso</span>' : ''}
          <div style="background:${escapeHtml(u.color || '#1D7A58')}" class="w-14 h-14 rounded-full flex items-center justify-center text-white shadow-sm">
            ${userAvatarSVG('w-7 h-7')}
          </div>
          <span class="font-display font-bold text-sm text-slate-900 truncate max-w-full">${escapeHtml(u.name)}</span>
        </button>
      `;
    }).join('');
  }
  lucide.createIcons();
}

function showOnboardingView(canBack) {
  document.getElementById('login-avatars-view').classList.add('hidden');
  document.getElementById('login-pin-view').classList.add('hidden');
  document.getElementById('login-onboarding-view').classList.remove('hidden');
  document.getElementById('ob-back-btn').classList.toggle('hidden', !canBack);
  document.getElementById('ob-script-url').value = appState.scriptUrl || '';
}

async function connectFromOnboarding() {
  const url = document.getElementById('ob-script-url').value.trim();
  if (!url || !url.startsWith('http')) {
    showToast('Cole uma URL válida terminada em /exec.', 'error');
    return;
  }
  appState.scriptUrl = url;
  saveState(false);
  updateCloudBadge();
  showToast('Conectando à planilha...', 'info');
  try {
    const res = await fetch(`${url}?action=load`);
    const json = await res.json();
    if (json.ok && json.data) {
      appState = sanitizeIncomingState(json.data, url);
      saveState(false, false);
      showToast('Dados da planilha carregados!');
      renderLoginView();
    } else {
      showToast('URL salva! Agora crie o primeiro usuário abaixo.', 'info');
    }
  } catch {
    showToast('Não foi possível conectar. Verifique a URL e permissão "Qualquer pessoa".', 'error');
  }
}

function handleFirstUserSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('ob-name').value.trim();
  const pin = document.getElementById('ob-pin').value.trim();
  if (!name) { showToast('Informe seu nome.', 'error'); return; }
  if (!/^\d{6}$/.test(pin)) { showToast('O PIN deve conter exatamente 6 dígitos numéricos.', 'error'); return; }
  const color = document.getElementById('ob-color').value;
  const initBank = parseFloat(document.getElementById('ob-bank').value || '0');
  const initWallet = parseFloat(document.getElementById('ob-wallet').value || '0');
  const obUrl = document.getElementById('ob-script-url').value.trim();
  if (obUrl && obUrl.startsWith('http')) appState.scriptUrl = obUrl;

  const newUser = {
    id: 'u_' + Date.now(),
    name, pin, color,
    initBank, initWallet,
    isAdmin: appState.users.length === 0
  };
  appState.users.push(newUser);
  saveState(true);
  currentUser = newUser;
  localStorage.setItem(LAST_USER_KEY, newUser.id);
  enterApp();
  showToast(`Bem-vindo(a), ${name}!`);
}

function selectAvatar(userId) {
  const u = appState.users.find(x => x.id === userId);
  if (!u) return;
  selectedAvatarUser = u;
  pinBuffer = '';
  updatePinDots();
  document.getElementById('pin-error').textContent = '';
  document.getElementById('login-avatars-view').classList.add('hidden');
  document.getElementById('login-pin-view').classList.remove('hidden');
  document.getElementById('pin-selected-avatar').innerHTML = `
    <div style="background:${escapeHtml(u.color || '#1D7A58')}" class="w-16 h-16 rounded-full flex items-center justify-center text-white shadow-md mb-2">
      ${userAvatarSVG('w-8 h-8')}
    </div>
    <span class="font-display font-bold text-lg text-slate-900">${escapeHtml(u.name)}</span>
    <span class="text-xs text-slate-500">Digite seu PIN de 6 dígitos</span>
  `;
}

function backToAvatars() {
  pinBuffer = '';
  renderLoginView();
}

function pressPin(d) {
  if (pinBuffer.length >= 6) return;
  pinBuffer += d;
  updatePinDots();
  if (pinBuffer.length === 6) {
    if (selectedAvatarUser && selectedAvatarUser.pin === pinBuffer) {
      currentUser = selectedAvatarUser;
      localStorage.setItem(LAST_USER_KEY, currentUser.id);
      enterApp();
    } else {
      document.getElementById('pin-error').textContent = 'PIN incorreto.';
      setTimeout(() => { pinBuffer = ''; updatePinDots(); }, 450);
    }
  }
}
function backspacePin() { pinBuffer = pinBuffer.slice(0, -1); updatePinDots(); }
function clearPin() { pinBuffer = ''; updatePinDots(); }
function updatePinDots() {
  document.querySelectorAll('#pin-dots span').forEach((dot, i) => {
    dot.className = i < pinBuffer.length
      ? 'w-3.5 h-3.5 rounded-full bg-brand-600 border-2 border-brand-600 scale-110 transition-all'
      : 'w-3.5 h-3.5 rounded-full border-2 border-slate-300 bg-transparent transition-all';
  });
}

// ==================== GUIA GOOGLE SHEETS MODAL ====================
async function loadLatestCodeGsText() {
  try {
    const res = await fetch('./Code.gs', { cache: 'no-store' });
    if (res.ok) return await res.text();
  } catch {}
  return CODE_GS_FALLBACK;
}
async function openSheetsGuideModal() {
  document.getElementById('code-gs-block').textContent = 'Carregando Code.gs...';
  document.getElementById('modal-script-url').value = appState.scriptUrl || '';
  document.getElementById('modal-sheets-guide').classList.remove('hidden');
  lucide.createIcons();
  document.getElementById('code-gs-block').textContent = await loadLatestCodeGsText();
}
function closeSheetsGuideModal() { document.getElementById('modal-sheets-guide').classList.add('hidden'); }
async function copyCodeGs() {
  copyTextToClipboard(await loadLatestCodeGsText(), 'Code.gs copiado!');
}
async function saveScriptUrlFromModal() {
  const url = document.getElementById('modal-script-url').value.trim();
  appState.scriptUrl = url;
  saveState(false);
  updateCloudBadge();
  closeSheetsGuideModal();
  showToast('URL do Google Apps Script salva!');
  if (url && url.startsWith('http')) {
    await pullFromCloud();
    if (!currentUser) renderLoginView();
  }
}

// ==================== ENTRADA E NAVEGAÇÃO DO APP ====================
function enterApp() {
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  const hAvatar = document.getElementById('header-user-avatar');
  hAvatar.style.backgroundColor = currentUser.color || '#1D7A58';
  hAvatar.innerHTML = userAvatarSVG('w-3.5 h-3.5');
  document.getElementById('header-user-name').textContent = currentUser.name;
  document.getElementById('launch-user-label').textContent = currentUser.name;
  document.getElementById('dash-month-picker').value = getCurrentMonthStr();
  document.getElementById('flt-month').value = getCurrentMonthStr();
  document.getElementById('sim-month-picker').value = getCurrentMonthStr();
  document.getElementById('sim-start-month').value = getCurrentMonthStr();
  document.getElementById('sim-loan-first-month').value = addMonths(getCurrentMonthStr(), 1);
  simLoanFirstMonthTouched = false;
  toggleSimInstallments();
  document.getElementById('reg-date').value = getTodayStr();
  document.getElementById('card-first-month').value = getCurrentMonthStr();
  document.getElementById('loan-first-month').value = getCurrentMonthStr();
  document.getElementById('cfg-script-url').value = appState.scriptUrl || '';
  document.getElementById('card-purchase-date').value = getTodayStr();
  document.getElementById('inv-date').value = getTodayStr();
  updateCloudBadge();
  setLaunchMode('regular');
  setRegularType('expense');
  setInvestOp('deposit');
  populateGuaranteedCardDropdown('inv-guaranteed-card');
  populateFilterDropdowns();
  switchTab('dashboard');
  lastCloudSig = getStateSignature(appState);
  if (appState.scriptUrl) {
    pullFromCloud(true);
    startAutoSync();
  }
  updateNotifBadge();
  checkAndSendDueNotifications();
  if (typeof runPendingQuickAction === 'function') runPendingQuickAction();
}

function logout() {
  if (syncTimerId) { clearInterval(syncTimerId); syncTimerId = null; }
  currentUser = null;
  selectedAvatarUser = null;
  pinBuffer = '';
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('login-screen').classList.remove('hidden');
  renderLoginView();
}

function switchTab(tabName) {
  activeTab = tabName;
  document.querySelectorAll('.tab-section').forEach(s => s.classList.add('hidden'));
  document.getElementById(`tab-${tabName}`).classList.remove('hidden');
  document.querySelectorAll('.nav-btn-desktop').forEach(b => {
    b.className = b.dataset.nav === tabName
      ? 'nav-btn-desktop px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all bg-white text-brand-700 shadow-xs'
      : 'nav-btn-desktop px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all text-slate-600 hover:text-slate-900';
  });
  document.querySelectorAll('.nav-btn-mobile').forEach(b => {
    b.className = b.dataset.nav === tabName
      ? 'nav-btn-mobile flex flex-col items-center gap-0.5 text-[10px] font-bold text-brand-600 px-2 py-1'
      : 'nav-btn-mobile flex flex-col items-center gap-0.5 text-[10px] font-bold text-slate-500 px-2 py-1';
  });
  if (tabName === 'dashboard') renderDashboard();
  if (tabName === 'launch') { populateCardFormDropdowns(); populateGuaranteedCardDropdown('inv-guaranteed-card'); }
  if (tabName === 'statement') { populateFilterDropdowns(); renderStatement(); }
  if (tabName === 'simulator') renderSimulator();
  if (tabName === 'config') renderConfigAll();
  lucide.createIcons();
}

// ==================== LANÇAMENTOS (3 MODOS) ====================
function setLaunchMode(mode) {
  ['regular', 'card', 'loan', 'invest'].forEach(m => {
    const f = document.getElementById(`form-${m}`);
    const b = document.getElementById(`mode-btn-${m}`);
    if (f) f.classList.toggle('hidden', m !== mode);
    if (b) b.className = m === mode
      ? 'py-2 rounded-xl text-xs font-bold bg-white text-brand-700 shadow-xs transition-all'
      : 'py-2 rounded-xl text-xs font-bold text-slate-600 transition-all';
  });
  if (mode === 'card') populateCardFormDropdowns();
  if (mode === 'invest') populateGuaranteedCardDropdown('inv-guaranteed-card');
}

function setRegularType(type) {
  regularType = type;
  document.getElementById('btn-type-expense').className = type === 'expense'
    ? 'py-2 rounded-lg text-xs font-bold bg-rose-600 text-white' : 'py-2 rounded-lg text-xs font-bold text-slate-600';
  document.getElementById('btn-type-income').className = type === 'income'
    ? 'py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white' : 'py-2 rounded-lg text-xs font-bold text-slate-600';

  const grpSel = document.getElementById('reg-group');
  grpSel.innerHTML = appState.categories.filter(c => c.type === type).map(g => `<option value="${escapeHtml(g.group)}">${escapeHtml(g.group)}</option>`).join('');
  populateRegSubcategories();

  const paySel = document.getElementById('reg-payment');
  paySel.innerHTML = PAYMENT_METHODS.filter(m => m.type === type && m.code !== 'CC' && m.code !== 'PC').map(m => `<option value="${m.code}">${m.label}</option>`).join('');
}

function populateRegSubcategories() {
  const g = appState.categories.find(c => c.group === document.getElementById('reg-group').value);
  document.getElementById('reg-sub').innerHTML = g ? g.items.map(i => `<option value="${escapeHtml(i.code)}|${escapeHtml(i.name)}">${escapeHtml(i.code)} — ${escapeHtml(i.name)}</option>`).join('') : '';
  toggleRegF7Hint();
}
function toggleRegF7Hint() {
  const hint = document.getElementById('reg-f7-hint');
  if (!hint) return;
  const val = document.getElementById('reg-sub')?.value || '';
  const isF7 = regularType === 'expense' && val.startsWith('F7|');
  hint.classList.toggle('hidden', !isF7);
}

function toggleRegRecurringDay() {
  document.getElementById('reg-due-day-wrap').classList.toggle('hidden', !document.getElementById('reg-recurring').checked);
}

function handleRegularSubmit(e) {
  e.preventDefault();
  const amount = parseFloat(document.getElementById('reg-amount').value);
  const date = document.getElementById('reg-date').value;
  const group = document.getElementById('reg-group').value;
  const [code, subgroup] = document.getElementById('reg-sub').value.split('|');
  const payment = document.getElementById('reg-payment').value;
  const isRec = document.getElementById('reg-recurring').checked;
  const dueDay = isRec ? parseInt(document.getElementById('reg-due-day').value || '5', 10) : parseInt(date.split('-')[2], 10);
  const desc = document.getElementById('reg-desc').value.trim() || subgroup;
  const seriesId = isRec ? 'ser_' + Date.now() : null;

  const baseMonth = date.slice(0, 7);
  const count = isRec ? 12 : 1;

  for (let i = 0; i < count; i++) {
    const m = addMonths(baseMonth, i);
    const dt = i === 0 ? date : makeDateInMonth(m, dueDay);
    const postModeEl = document.querySelector('input[name="reg-post-mode"]:checked');
    const postMode = isRec && postModeEl ? postModeEl.value : 'auto';
    const isPending = (postMode === 'confirm' && dt >= getTodayStr());
    appState.transactions.unshift({
      id: `tx_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
      date: dt, dueDay, userId: currentUser.id, userName: currentUser.name,
      type: regularType, code, group, subgroup, payment, amount,
      description: desc, isRecurring: isRec, seriesId,
      postMode, status: isPending ? 'pending' : 'confirmed'
    });
  }
  saveState(true);
  document.getElementById('form-regular').reset();
  document.getElementById('reg-date').value = getTodayStr();
  document.getElementById('reg-due-day-wrap').classList.add('hidden');
  setRegularType(regularType);
  showToast(isRec ? 'Lançamento recorrente projetado por 12 meses!' : 'Lançamento salvo!');
  switchTab('dashboard');
}

function populateCardFormDropdowns() {
  const warn = document.getElementById('card-empty-warn');
  const sel = document.getElementById('card-select');
  if (appState.cards.length === 0) {
    warn.classList.remove('hidden');
    sel.innerHTML = '<option value="">Nenhum cartão cadastrado</option>';
  } else {
    warn.classList.add('hidden');
    sel.innerHTML = appState.cards.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (Venc. dia ${c.dueDay})</option>`).join('');
  }
  const grpSel = document.getElementById('card-group');
  grpSel.innerHTML = appState.categories.filter(c => c.type === 'expense').map(g => `<option value="${escapeHtml(g.group)}">${escapeHtml(g.group)}</option>`).join('');
  populateCardSubcategories();
  suggestCardFirstMonth();
}

function populateCardSubcategories() {
  const g = appState.categories.find(c => c.group === document.getElementById('card-group').value);
  document.getElementById('card-sub').innerHTML = g ? g.items.map(i => `<option value="${escapeHtml(i.code)}|${escapeHtml(i.name)}">${escapeHtml(i.code)} — ${escapeHtml(i.name)}</option>`).join('') : '';
}

function handleCardSubmit(e) {
  e.preventDefault();
  const cardId = document.getElementById('card-select').value;
  const card = appState.cards.find(c => c.id === cardId);
  if (!card) { showToast('Cadastre um cartão primeiro em Configurações.', 'error'); return; }

  const valMode = document.getElementById('card-val-mode').value;
  const rawVal = parseFloat(document.getElementById('card-amount').value);
  const currInst = Math.max(1, parseInt(document.getElementById('card-curr-inst').value || '1', 10));
  const totalInst = Math.max(currInst, parseInt(document.getElementById('card-total-inst').value || '1', 10));
  const firstMonth = document.getElementById('card-first-month').value;
  const group = document.getElementById('card-group').value;
  const [code, subgroup] = document.getElementById('card-sub').value.split('|');
  const desc = document.getElementById('card-desc').value.trim();

  const seriesId = totalInst > 1 ? 'cc_' + Date.now() : null;
  const { baseCents, remainderCents } = valMode === 'total'
    ? splitCents(rawVal, totalInst)
    : { baseCents: Math.round(rawVal * 100), remainderCents: 0 };

  const pDateVal = document.getElementById('card-purchase-date').value || getTodayStr();
  let offset = 0;
  for (let p = currInst; p <= totalInst; p++) {
    const m = addMonths(firstMonth, offset);
    const dt = makeDateInMonth(m, card.dueDay);
    // Ajuste de arredondamento de centavos na ÚLTIMA parcela
    const cents = p === totalInst ? baseCents + remainderCents : baseCents;
    appState.transactions.unshift({
      id: `tx_cc_${Date.now()}_${p}_${Math.random().toString(36).slice(2, 5)}`,
      date: dt, dueDay: card.dueDay, userId: currentUser.id, userName: currentUser.name,
      type: 'expense', code, group, subgroup,
      purchaseDate: pDateVal,
      payment: totalInst > 1 ? 'PC' : 'CC',
      cardId: card.id, amount: Number((cents / 100).toFixed(2)),
      installmentCurrent: p, installmentTotal: totalInst,
      description: desc, seriesId,
      status: 'confirmed',
      paid: false,
      paidAmount: 0
    });
    offset++;
  }
  saveState(true);
  document.getElementById('form-card').reset();
  document.getElementById('card-curr-inst').value = '1';
  document.getElementById('card-total-inst').value = '1';
  document.getElementById('card-purchase-date').value = getTodayStr();
  suggestCardFirstMonth();
  updateCardFormPreviews();
  showToast(totalInst > 1 ? `Compra parcelada lançada (${totalInst - currInst + 1} fatura(s))!` : 'Compra à vista lançada no cartão!');
  switchTab('dashboard');
}

function handleLoanSubmit(e) {
  e.preventDefault();
  const principal = parseFloat(document.getElementById('loan-principal').value);
  const instVal = parseFloat(document.getElementById('loan-inst-val').value);
  const qty = Math.max(1, parseInt(document.getElementById('loan-qty').value || '1', 10));
  const dueDay = parseInt(document.getElementById('loan-due-day').value || '10', 10);
  const firstMonth = document.getElementById('loan-first-month').value;
  const desc = document.getElementById('loan-desc').value.trim();
  const seriesId = 'loan_' + Date.now();

  appState.transactions.unshift({
    id: `tx_loan_in_${Date.now()}`,
    date: getTodayStr(), dueDay: new Date().getDate(),
    userId: currentUser.id, userName: currentUser.name,
    type: 'income', code: 'R6', group: 'Receita', subgroup: 'Outras Receitas',
    payment: 'DP', amount: principal, description: `Empréstimo recebido: ${desc}`,
    isLoan: true, seriesId
  });

  for (let i = 0; i < qty; i++) {
    const m = addMonths(firstMonth, i);
    const dt = makeDateInMonth(m, dueDay);
    appState.transactions.unshift({
      id: `tx_loan_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
      date: dt, dueDay, userId: currentUser.id, userName: currentUser.name,
      type: 'expense', code: 'F1', group: 'Serviços Financeiros', subgroup: 'Empréstimos',
      payment: 'DB', amount: instVal,
      installmentCurrent: i + 1, installmentTotal: qty,
      description: `Parcela ${desc}`, isLoan: true, seriesId
    });
  }

  saveState(true);
  document.getElementById('form-loan').reset();
  document.getElementById('loan-first-month').value = getCurrentMonthStr();
  showToast('Empréstimo creditado e parcelas projetadas!');
  switchTab('dashboard');
}

// ==================== DASHBOARD & PROJEÇÃO 6 MESES ====================
function renderDashboard() {
  const month = document.getElementById('dash-month-picker').value || getCurrentMonthStr();

  let totalBank = 0, totalWallet = 0;
  const userBalances = {};
  appState.users.forEach(u => {
    userBalances[u.id] = { user: u, bank: Number(u.initBank || 0), wallet: Number(u.initWallet || 0) };
  });

  let totalInvest = 0;
  appState.transactions.forEach(t => {
    const txMonth = (t.date || '').slice(0, 7);
    if (txMonth > month) return;
    const val = Number(t.amount || 0);
    if (t.type === 'invest_deposit') {
      totalInvest += val;
      const ub = userBalances[t.userId];
      if (ub) { if (t.payment === 'DI') ub.wallet -= val; else ub.bank -= val; }
      return;
    }
    if (t.type === 'invest_withdraw') {
      totalInvest -= val;
      const ub = userBalances[t.userId];
      if (ub) { if (t.payment === 'DI') ub.wallet += val; else ub.bank += val; }
      return;
    }
    if (t.status === 'pending') return;
    const ub = userBalances[t.userId];
    if (!ub) return;
    if (t.type === 'income') {
      if (t.payment === 'RD') ub.wallet += val;
      else ub.bank += val;
    } else {
      if (t.payment === 'DI') ub.wallet -= val;
      else if (t.payment === 'SQ') { ub.bank -= val; ub.wallet += val; }
      else if (['DB', 'TR', 'CH'].includes(t.payment)) ub.bank -= val;
    }
  });
  const invEl = document.getElementById('kpi-invest-balance');
  if (invEl) invEl.textContent = formatBRL(totalInvest);
  renderPendingBanner();

  Object.values(userBalances).forEach(ub => {
    totalBank += ub.bank;
    totalWallet += ub.wallet;
  });

  document.getElementById('dash-family-grand-total').textContent = `Família: ${formatBRL(totalBank + totalWallet)}`;
  document.getElementById('dash-user-transparency').innerHTML = Object.values(userBalances).map(ub => `
    <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3">
      <div style="background:${escapeHtml(ub.user.color || '#1D7A58')}" class="w-11 h-11 rounded-full flex items-center justify-center text-white shrink-0">
        ${userAvatarSVG('w-6 h-6')}
      </div>
      <div class="min-w-0 flex-1 text-xs">
        <div class="font-display font-bold text-sm text-slate-900 truncate">${escapeHtml(ub.user.name)}</div>
        <div class="text-slate-500">Conta: <strong class="text-slate-800">${formatBRL(ub.bank)}</strong></div>
        <div class="text-slate-500">Carteira: <strong class="text-slate-800">${formatBRL(ub.wallet)}</strong></div>
      </div>
      <div class="text-right shrink-0">
        <span class="text-[10px] font-bold text-slate-400 uppercase block">Total</span>
        <strong class="text-sm text-brand-700">${formatBRL(ub.bank + ub.wallet)}</strong>
      </div>
    </div>
  `).join('');

  const mTxs = appState.transactions.filter(t => (t.date || '').startsWith(month));
  let inc = 0, exp = 0, cardBillCents = 0, cardBillRemCents = 0, pendInc = 0, pendExp = 0;
  const gTotals = {};
  mTxs.forEach(t => {
    // Investimentos, saques (SQ) e pagamentos de fatura (F7) não duplicam despesas do mês
    if (isInvestTx(t) || isInternalTransfer(t) || isCardBillPayment(t)) return;
    const val = Number(t.amount || 0);
    if (t.status === 'pending') {
      if (t.type === 'income') pendInc += val;
      else pendExp += val;
      return;
    }
    if (t.type === 'income') inc += val;
    else {
      exp += val;
      if (isCardPurchase(t)) {
        cardBillCents += getTxTotalCents(t);
        cardBillRemCents += getTxRemainingCents(t);
      }
      gTotals[t.group] = (gTotals[t.group] || 0) + val;
    }
  });
  const bal = inc - exp;

  document.getElementById('kpi-bank-balance').textContent = formatBRL(totalBank);
  document.getElementById('kpi-wallet-balance').textContent = formatBRL(totalWallet);
  document.getElementById('kpi-card-bill').textContent = formatBRL(cardBillCents / 100);
  const billSubEl = document.getElementById('kpi-card-bill-sub');
  if (billSubEl) {
    if (cardBillCents === 0) {
      billSubEl.textContent = 'Sem compras neste mês';
      billSubEl.className = 'text-[11px] font-medium text-slate-400 mt-0.5';
    } else if (cardBillRemCents === 0) {
      billSubEl.textContent = 'Faturas quitadas';
      billSubEl.className = 'text-[11px] font-bold text-emerald-700 mt-0.5';
    } else if (cardBillRemCents < cardBillCents) {
      billSubEl.textContent = `Parcial • em aberto: ${formatBRL(cardBillRemCents / 100)}`;
      billSubEl.className = 'text-[11px] font-bold text-amber-700 mt-0.5';
    } else {
      billSubEl.textContent = `Em aberto: ${formatBRL(cardBillRemCents / 100)}`;
      billSubEl.className = 'text-[11px] font-semibold text-rose-600/90 mt-0.5';
    }
  }
  document.getElementById('kpi-month-income').textContent = formatBRL(inc);
  document.getElementById('kpi-month-expense').textContent = formatBRL(exp);
  document.getElementById('kpi-month-balance').textContent = formatBRL(bal);

  renderDashboardCardsSummary(month);

  const pendIncEl = document.getElementById('kpi-month-income-pend');
  if (pendIncEl) {
    pendIncEl.textContent = `+ ${formatBRL(pendInc)} pendente`;
    pendIncEl.classList.toggle('hidden', pendInc <= 0);
  }
  const pendExpEl = document.getElementById('kpi-month-expense-pend');
  if (pendExpEl) {
    pendExpEl.textContent = `+ ${formatBRL(pendExp)} pendente`;
    pendExpEl.classList.toggle('hidden', pendExp <= 0);
  }

  const tag = document.getElementById('dash-status-tag');
  if (bal > 0 && inc > 0 && (exp / inc) <= 0.85) {
    tag.className = 'px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 bg-emerald-100 text-emerald-800';
    tag.innerHTML = '<i data-lucide="check-circle-2" class="w-4 h-4"></i><span>No Azul</span>';
  } else if (bal >= 0) {
    tag.className = 'px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 bg-amber-100 text-amber-800';
    tag.innerHTML = '<i data-lucide="alert-triangle" class="w-4 h-4"></i><span>Atenção</span>';
  } else {
    tag.className = 'px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 bg-rose-100 text-rose-800';
    tag.innerHTML = '<i data-lucide="alert-octagon" class="w-4 h-4"></i><span>Déficit</span>';
  }

  const projLabels = [], projInc = [], projExp = [], projBal = [];
  let rowsHtml = '';
  const brlTooltip = {
    callbacks: {
      label: ctx => {
        const v = ctx.parsed && typeof ctx.parsed === 'object' ? ctx.parsed.y : ctx.parsed;
        const prefix = ctx.dataset.label ? `${ctx.dataset.label}: ` : '';
        return `${prefix}${formatBRL(v)}`;
      }
    }
  };

  for (let i = 0; i < 6; i++) {
    const pm = addMonths(month, i);
    let pI = 0, pE = 0, hasPend = false;
    appState.transactions.filter(t => (t.date || '').startsWith(pm)).forEach(t => {
      if (isInvestTx(t) || isInternalTransfer(t) || isCardBillPayment(t)) return;
      if (t.status === 'pending') hasPend = true;
      if (t.type === 'income') pI += Number(t.amount || 0);
      else pE += Number(t.amount || 0);
    });
    const pB = pI - pE;
    projLabels.push(monthLabel(pm));
    projInc.push(pI); projExp.push(pE); projBal.push(pB);
    rowsHtml += `
      <tr>
        <td class="py-2 pr-3 font-bold text-slate-800">${monthLabel(pm)}${hasPend ? ' <span class="text-[9px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">prev.</span>' : ''}</td>
        <td class="py-2 px-3 text-emerald-700 font-semibold">${formatBRL(pI)}</td>
        <td class="py-2 px-3 text-rose-700 font-semibold">${formatBRL(pE)}</td>
        <td class="py-2 pl-3 text-right font-extrabold ${pB >= 0 ? 'text-brand-700' : 'text-rose-700'}">${formatBRL(pB)}</td>
      </tr>
    `;
  }
  document.getElementById('projection-table-body').innerHTML = rowsHtml;

  if (charts.proj) charts.proj.destroy();
  charts.proj = new Chart(document.getElementById('chart-projection'), {
    type: 'bar',
    data: {
      labels: projLabels,
      datasets: [
        { label: 'Receitas', data: projInc, backgroundColor: '#10B981', borderRadius: 6 },
        { label: 'Despesas', data: projExp, backgroundColor: '#F43F5E', borderRadius: 6 },
        { label: 'Balanço', data: projBal, type: 'line', borderColor: '#4F46E5', backgroundColor: '#4F46E5', tension: 0.3 }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top' }, tooltip: brlTooltip } }
  });

  if (charts.incExp) charts.incExp.destroy();
  charts.incExp = new Chart(document.getElementById('chart-inc-exp'), {
    type: 'bar',
    data: {
      labels: ['Receitas', 'Despesas', 'Saldo'],
      datasets: [{ data: [inc, exp, bal], backgroundColor: ['#10B981', '#F43F5E', bal >= 0 ? '#3B82F6' : '#E11D48'], borderRadius: 8 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: brlTooltip } }
  });

  if (charts.groups) charts.groups.destroy();
  const gl = Object.keys(gTotals), gv = Object.values(gTotals);
  charts.groups = new Chart(document.getElementById('chart-groups'), {
    type: 'doughnut',
    data: {
      labels: gl.length ? gl : ['Sem despesas'],
      datasets: [{ data: gv.length ? gv : [1], backgroundColor: gv.length ? ['#1D7A58','#3B82F6','#F59E0B','#EF4444','#8B5CF6','#EC4899','#14B8A6','#6366F1'] : ['#E2E8F0'] }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
        tooltip: gv.length ? { callbacks: { label: ctx => `${ctx.label}: ${formatBRL(ctx.parsed)}` } } : { enabled: false }
      }
    }
  });

  lucide.createIcons();
}

// ==================== EXTRATO & EDIÇÃO DE SÉRIES ====================
function populateFilterDropdowns() {
  const keep = id => {
    const el = document.getElementById(id);
    return el ? el.value : 'all';
  };
  const restore = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.value = Array.from(el.options).some(o => o.value === val) ? val : 'all';
  };
  const prevG = keep('flt-group'), prevU = keep('flt-user'), prevP = keep('flt-payment'), prevC = keep('flt-card');

  document.getElementById('flt-group').innerHTML = '<option value="all">Grupo: Todos</option>' +
    appState.categories.map(c => `<option value="${escapeHtml(c.group)}">${escapeHtml(c.group)}</option>`).join('') +
    '<option value="Investimentos">Investimentos</option>';
  document.getElementById('flt-user').innerHTML = '<option value="all">Usuário: Todos</option>' +
    appState.users.map(u => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)}</option>`).join('');
  document.getElementById('flt-payment').innerHTML = '<option value="all">Pagto: Todos</option>' +
    PAYMENT_METHODS.map(m => `<option value="${escapeHtml(m.code)}">${escapeHtml(m.code)}</option>`).join('');
  document.getElementById('flt-card').innerHTML = '<option value="all">Cartão: Todos</option>' +
    appState.cards.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');

  restore('flt-group', prevG);
  restore('flt-user', prevU);
  restore('flt-payment', prevP);
  restore('flt-card', prevC);
}

function clearStatementMonth() {
  document.getElementById('flt-month').value = '';
  renderStatement();
}

function toggleInvoiceAccordion(el) {
  const key = el.dataset.invkey;
  if (!key) return;
  if (el.open) openInvoiceAccordions.add(key);
  else openInvoiceAccordions.delete(key);
}

function openCardInvoicesInStatement(cardId, monthStr) {
  document.getElementById('flt-card').value = cardId || 'all';
  if (monthStr) document.getElementById('flt-month').value = monthStr;
  document.getElementById('flt-type').value = 'all';
  document.getElementById('flt-payment').value = 'all';
  document.getElementById('flt-group').value = 'all';
  const grpChk = document.getElementById('flt-group-invoices');
  if (grpChk) grpChk.checked = true;
  if (monthStr && cardId) openInvoiceAccordions.add(`${cardId}::${monthStr}`);
  switchTab('statement');
}

function renderTxRowHtml(t, compact = false) {
  const card = t.cardId ? appState.cards.find(c => c.id === t.cardId) : null;
  const isInv = isInvestTx(t);
  const isSq = isInternalTransfer(t);
  const isF7 = isCardBillPayment(t);
  const isCC = isCardPurchase(t);
  const guarCard = isInv && t.guaranteedCardId ? appState.cards.find(c => c.id === t.guaranteedCardId) : null;

  const badgeCls = t.type === 'income' ? 'bg-emerald-50 text-emerald-700'
    : isInv ? 'bg-indigo-50 text-indigo-700'
    : isSq ? 'bg-sky-50 text-sky-700'
    : isF7 ? 'bg-slate-200 text-slate-800'
    : 'bg-rose-50 text-rose-700';
  const valCls = t.type === 'income' ? 'text-emerald-700'
    : isInv ? 'text-indigo-700'
    : isSq ? 'text-sky-700'
    : isF7 ? 'text-slate-700'
    : 'text-rose-700';
  const valSign = isSq ? '⇄' : (t.type === 'income' || t.type === 'invest_deposit' ? '+' : '-');
  const paidCents = isCC ? getTxPaidCents(t) : 0;
  const totCents = isCC ? getTxTotalCents(t) : 0;
  const paidBadge = isCC
    ? (t.paid
      ? '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">Paga</span>'
      : (paidCents > 0 ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">Parcial (${formatBRL(paidCents/100)})</span>` : ''))
    : '';
  const f7Note = isF7
    ? `<div class="text-[11px] text-slate-500 truncate">${t.discount > 0 ? `Desconto: ${formatBRL(t.discount)} • ` : ''}${Array.isArray(t.settledAllocations) && t.settledAllocations.length ? `${t.settledAllocations.length} item(ns) quitado(s)/abatido(s) • ` : ''}Não duplica despesa</div>`
    : '';
  const hasNfce = Boolean(t.nfceKey || Number(t.nfceItemsCount || 0) > 0);
  const nfceOpen = hasNfce && typeof expandedNfceTxs !== 'undefined' && expandedNfceTxs.has(t.id);
  const nfceItemsLabel = Number(t.nfceItemsCount || 0) > 0 ? `${t.nfceItemsCount} item(ns)` : 'Itens NFC-e';
  const nfceBadgeBtn = hasNfce
    ? `<button type="button" data-txid="${escapeHtml(t.id)}" onclick="toggleNfceItemsInline(this.dataset.txid)" title="Expandir/recolher itens do cupom fiscal" class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition-colors">
         <i data-lucide="receipt-text" class="w-3 h-3"></i>
         <span>${escapeHtml(nfceItemsLabel)}</span>
         <i id="nfce-chev-${escapeHtml(t.id)}" data-lucide="chevron-down" class="w-3 h-3 nfce-chevron ${nfceOpen ? 'is-open' : ''}"></i>
       </button>`
    : '';
  const padCls = compact ? 'p-2.5 rounded-xl bg-white border border-slate-200/90' : 'p-3.5 rounded-2xl bg-white border border-slate-200';
  return `
    <div class="${padCls}">
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5 mb-1">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${badgeCls}">${escapeHtml(t.code)}</span>
            <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">${escapeHtml(t.payment)}</span>
            ${isSq ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800">Transferência</span>' : ''}
            ${isF7 ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">Pagto. Fatura</span>' : ''}
            ${t.isRecurring ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-700">Recorrente</span>' : ''}
            ${t.isLoan ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700">Empréstimo</span>' : ''}
            ${t.installmentTotal > 1 ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">Parcela ${t.installmentCurrent}/${t.installmentTotal}</span>` : ''}
            ${card && !compact ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700">${escapeHtml(card.name)}</span>` : ''}
            ${guarCard ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">Garantia: ${escapeHtml(guarCard.name)}</span>` : ''}
            ${paidBadge}
            ${nfceBadgeBtn}
            <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-brand-50 text-brand-700">${escapeHtml(t.userName)}</span>
            ${t.purchaseDate ? `<span class="text-[11px] text-slate-500">Compra: ${escapeHtml(t.purchaseDate)} •</span>` : ''}
            <span class="text-[11px] text-slate-400">${isCC ? 'Venc' : 'Data'}: ${escapeHtml(t.date)}</span>
            ${t.status === 'pending' ? '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">Pendente</span>' : ''}
          </div>
          <div class="font-bold text-sm text-slate-900 truncate ${hasNfce ? 'cursor-pointer hover:text-brand-700' : ''}" ${hasNfce ? `data-txid="${escapeHtml(t.id)}" onclick="toggleNfceItemsInline(this.dataset.txid)"` : ''}>${escapeHtml(t.description)}</div>
          <div class="text-xs text-slate-500 truncate">${escapeHtml(t.group)} • ${escapeHtml(t.subgroup)}</div>
          ${f7Note}
        </div>
        <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <div class="text-right">
            <div class="font-display font-extrabold text-sm sm:text-base ${valCls} ${isCC && t.paid ? 'line-through opacity-65' : ''}">
              ${valSign} ${formatBRL(t.amount)}
            </div>
            ${isCC && !t.paid && paidCents > 0 ? `<div class="text-[10px] font-semibold text-amber-700">Resta ${formatBRL((totCents - paidCents)/100)}</div>` : ''}
          </div>
          <button data-txid="${escapeHtml(t.id)}" onclick="openEditTx(this.dataset.txid)" title="Editar lançamento" class="p-2 rounded-xl text-slate-400 hover:text-brand-600 hover:bg-brand-50 transition-colors">
            <i data-lucide="pencil" class="w-4 h-4"></i>
          </button>
          <button data-txid="${escapeHtml(t.id)}" onclick="requestDeleteTx(this.dataset.txid)" title="Excluir lançamento" class="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>
      ${hasNfce ? `<div id="nfce-panel-${escapeHtml(t.id)}" class="${nfceOpen ? '' : 'hidden'} mt-2.5 pt-2.5 border-t border-slate-100">${nfceOpen && typeof renderNfceInlineBodyHtml === 'function' ? renderNfceInlineBodyHtml(t) : ''}</div>` : ''}
    </div>
  `;
}

function renderInvoiceAccordionHtml(bucket) {
  const { key, cardId, month, card, items, stats } = bucket;
  const cardName = card ? card.name : 'Cartão removido';
  const isOpen = openInvoiceAccordions.has(key);
  const avista = items.filter(t => t.payment === 'CC').sort((a, b) => (a.purchaseDate || a.date) > (b.purchaseDate || b.date) ? 1 : -1);
  const parceladas = items.filter(t => t.payment === 'PC').sort((a, b) => (a.purchaseDate || a.date) > (b.purchaseDate || b.date) ? 1 : -1);
  const sumAV = avista.reduce((s, t) => s + getTxTotalCents(t), 0) / 100;
  const sumPC = parceladas.reduce((s, t) => s + getTxTotalCents(t), 0) / 100;
  const linkedF7 = (appState.transactions || []).filter(t =>
    isCardBillPayment(t) && t.cardId === cardId && t.invoiceMonth === month
  );
  const hasFutureUnpaid = card && (appState.transactions || []).some(t =>
    isCardPurchase(t) && t.cardId === cardId && !t.paid && (t.date || '').slice(0, 7) > month
  );

  const countParts = [];
  if (avista.length) countParts.push(`${avista.length} à vista`);
  if (parceladas.length) countParts.push(`${parceladas.length} parcelada(s)`);

  return `
    <details class="group bg-white rounded-2xl border ${stats.status === 'overdue' ? 'border-rose-300 ring-1 ring-rose-100' : stats.status === 'paid' ? 'border-emerald-200' : 'border-slate-200'} shadow-2xs overflow-hidden" data-invkey="${escapeHtml(key)}" ontoggle="toggleInvoiceAccordion(this)" ${isOpen ? 'open' : ''}>
      <summary class="cursor-pointer list-none p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          <div class="w-10 h-10 rounded-xl ${stats.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : stats.status === 'overdue' ? 'bg-rose-100 text-rose-700' : 'bg-rose-50 text-rose-600'} flex items-center justify-center shrink-0">
            <i data-lucide="credit-card" class="w-5 h-5"></i>
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <strong class="font-display text-sm text-slate-900 truncate">Fatura ${escapeHtml(cardName)} — ${monthLabel(month)}</strong>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${stats.badgeCls}">${escapeHtml(stats.label)}</span>
            </div>
            <div class="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
              <span>Venc: ${escapeHtml(stats.dueDate)}</span>
              <span>• ${countParts.join(' • ')}</span>
              ${stats.paid > 0 && stats.remaining > 0 ? `<span class="text-amber-700 font-semibold">• Pago ${formatBRL(stats.paid)} / Resta ${formatBRL(stats.remaining)}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0 ml-auto">
          <div class="text-right">
            <div class="font-display font-extrabold text-sm sm:text-base ${stats.status === 'paid' ? 'text-emerald-700' : 'text-rose-700'}">
              - ${formatBRL(stats.total)}
            </div>
            ${stats.remaining > 0 && stats.paid > 0 ? `<div class="text-[10px] font-bold text-amber-700">Resta ${formatBRL(stats.remaining)}</div>` : ''}
          </div>
          ${card && stats.remaining > 0 ? `
            <button type="button" data-cid="${escapeHtml(card.id)}" data-invmonth="${escapeHtml(month)}" onclick="event.preventDefault(); event.stopPropagation(); openPayInvoiceModal(this.dataset.cid, this.dataset.invmonth, 'invoice')" class="px-2.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold shadow-xs whitespace-nowrap">
              Pagar / Antecipar
            </button>` : (card && hasFutureUnpaid ? `
            <button type="button" data-cid="${escapeHtml(card.id)}" data-invmonth="${escapeHtml(month)}" onclick="event.preventDefault(); event.stopPropagation(); openPayInvoiceModal(this.dataset.cid, this.dataset.invmonth, 'installments')" class="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold whitespace-nowrap">
              Antecipar Parc.
            </button>` : '')}
          <i data-lucide="chevron-down" class="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180"></i>
        </div>
      </summary>
      <div class="px-3.5 sm:px-4 pb-4 pt-2 border-t border-slate-100 bg-slate-50/70 space-y-3">
        ${avista.length ? `
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase tracking-wide px-1">
              <span>À vista (CC) — ${avista.length} item(ns)</span>
              <span class="text-rose-700">${formatBRL(sumAV)}</span>
            </div>
            <div class="space-y-1.5">${avista.map(t => renderTxRowHtml(t, true)).join('')}</div>
          </div>` : ''}
        ${parceladas.length ? `
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase tracking-wide px-1">
              <span>Parceladas (PC) — ${parceladas.length} parcela(s)</span>
              <span class="text-rose-700">${formatBRL(sumPC)}</span>
            </div>
            <div class="space-y-1.5">${parceladas.map(t => renderTxRowHtml(t, true)).join('')}</div>
          </div>` : ''}
        ${linkedF7.length ? `
          <div class="pt-2 border-t border-slate-200/80 space-y-1">
            <div class="text-[10px] font-bold text-slate-500 uppercase tracking-wide px-1">Pagamentos registrados nesta fatura (F7)</div>
            ${linkedF7.map(p => `
              <div class="px-2.5 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between gap-2 text-[11px]">
                <div class="min-w-0 text-emerald-900">
                  <strong>${escapeHtml(p.date)}</strong> • ${escapeHtml(p.payment)} • ${escapeHtml(p.description)}
                  ${p.discount > 0 ? `<span class="text-indigo-700 font-semibold"> (desc. ${formatBRL(p.discount)})</span>` : ''}
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <strong class="text-emerald-800">${formatBRL(p.amount)}</strong>
                  <button type="button" data-txid="${escapeHtml(p.id)}" onclick="requestDeleteTx(this.dataset.txid)" title="Desfazer pagamento e reabrir limite" class="p-1 rounded-lg text-rose-500 hover:bg-rose-100">
                    <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>
                  </button>
                </div>
              </div>`).join('')}
          </div>` : ''}
      </div>
    </details>
  `;
}

function renderStatement() {
  const fM = document.getElementById('flt-month').value;
  const fT = document.getElementById('flt-type').value;
  const fG = document.getElementById('flt-group').value;
  const fU = document.getElementById('flt-user').value;
  const fP = document.getElementById('flt-payment').value;
  const fC = document.getElementById('flt-card').value;
  const fS = document.getElementById('flt-search').value.trim().toLowerCase();
  const groupInvoices = document.getElementById('flt-group-invoices') ? document.getElementById('flt-group-invoices').checked : true;

  const list = appState.transactions.filter(t => {
    if (fM && !(t.date || '').startsWith(fM)) return false;
    if (fT === 'invest') { if (!isInvestTx(t)) return false; }
    else if (fT !== 'all' && t.type !== fT) return false;
    if (fG !== 'all' && t.group !== fG) return false;
    if (fU !== 'all' && t.userId !== fU) return false;
    if (fP !== 'all' && t.payment !== fP) return false;
    if (fC !== 'all' && t.cardId !== fC) return false;
    if (fS && !`${t.description} ${t.subgroup} ${t.group} ${t.code}`.toLowerCase().includes(fS)) return false;
    return true;
  }).sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));

  let sI = 0, sE = 0, sF7 = 0, f7Count = 0, sInvNet = 0, invCount = 0, hasPend = false;
  list.forEach(t => {
    const val = Number(t.amount || 0);
    if (t.status === 'pending') hasPend = true;
    if (isInvestTx(t)) {
      invCount++;
      sInvNet += t.type === 'invest_deposit' ? val : -val;
      return;
    }
    if (isInternalTransfer(t)) return;
    if (isCardBillPayment(t)) {
      f7Count++;
      sF7 += val;
      return;
    }
    if (t.type === 'income') sI += val;
    else sE += val;
  });

  const wrap = document.getElementById('statement-list');
  if (!list.length) {
    document.getElementById('stmt-count').textContent = '0 lançamento(s)';
    document.getElementById('stmt-sum-inc').textContent = `+ ${formatBRL(0)}`;
    document.getElementById('stmt-sum-exp').textContent = `- ${formatBRL(0)}`;
    const f7El = document.getElementById('stmt-sum-f7');
    if (f7El) f7El.classList.add('hidden');
    const invSumEl = document.getElementById('stmt-sum-inv');
    if (invSumEl) invSumEl.classList.add('hidden');
    const pendNoteEl = document.getElementById('stmt-pend-note');
    if (pendNoteEl) pendNoteEl.classList.add('hidden');
    wrap.innerHTML = `<div class="bg-white p-8 rounded-2xl border border-slate-200 text-center text-sm text-slate-400">Nenhum lançamento encontrado.</div>`;
    return;
  }

  document.getElementById('stmt-sum-inc').textContent = `+ ${formatBRL(sI)}`;
  document.getElementById('stmt-sum-exp').textContent = `- ${formatBRL(sE)}`;
  const f7El = document.getElementById('stmt-sum-f7');
  if (f7El) {
    f7El.textContent = `F7 pago: ${formatBRL(sF7)}`;
    f7El.classList.toggle('hidden', f7Count === 0);
  }
  const invSumEl = document.getElementById('stmt-sum-inv');
  if (invSumEl) {
    invSumEl.textContent = `Inv: ${sInvNet >= 0 ? '+' : ''}${formatBRL(sInvNet)}`;
    invSumEl.classList.toggle('hidden', invCount === 0);
  }
  const pendNoteEl = document.getElementById('stmt-pend-note');
  if (pendNoteEl) pendNoteEl.classList.toggle('hidden', !hasPend);

  if (!groupInvoices) {
    document.getElementById('stmt-count').textContent = `${list.length} lançamento(s)`;
    wrap.innerHTML = list.map(t => renderTxRowHtml(t, false)).join('');
    lucide.createIcons();
    return;
  }

  // Agrupa compras de cartão (CC/PC) por (cardId, invoiceMonth) em acordeões consolidados
  const bucketMap = new Map();
  const entries = [];
  list.forEach(t => {
    if (isCardPurchase(t)) {
      const cKey = t.cardId || '__no_card__';
      const mKey = (t.date || '').slice(0, 7);
      const key = `${cKey}::${mKey}`;
      if (!bucketMap.has(key)) {
        const card = cKey === '__no_card__' ? null : appState.cards.find(c => c.id === cKey);
        const b = { kind: 'invoice', key, cardId: cKey, month: mKey, card, items: [], sortDate: t.date || `${mKey}-10` };
        bucketMap.set(key, b);
        entries.push(b);
      }
      bucketMap.get(key).items.push(t);
    } else {
      entries.push({ kind: 'tx', tx: t, sortDate: t.date || '9999-99-99' });
    }
  });

  bucketMap.forEach(b => {
    b.stats = getInvoiceStats(b.items, b.card, b.month);
    b.sortDate = b.stats.dueDate;
  });
  entries.sort((a, b) => (a.sortDate > b.sortDate ? 1 : a.sortDate < b.sortDate ? -1 : 0));

  const invCountBuckets = bucketMap.size;
  document.getElementById('stmt-count').textContent = invCountBuckets > 0
    ? `${list.length} lançamento(s) • ${invCountBuckets} fatura(s)`
    : `${list.length} lançamento(s)`;

  wrap.innerHTML = entries.map(e => e.kind === 'invoice' ? renderInvoiceAccordionHtml(e) : renderTxRowHtml(e.tx, false)).join('');
  lucide.createIcons();
}

function revertCardPayment(f7Tx) {
  if (!f7Tx || !Array.isArray(f7Tx.settledAllocations)) return 0;
  let count = 0;
  f7Tx.settledAllocations.forEach(al => {
    const item = appState.transactions.find(t => t.id === al.txId);
    if (!item) return;
    const prevPaid = Math.round(Number(item.paidAmount || 0) * 100);
    const revCents = Math.round(Number(al.amount || 0) * 100);
    const newPaid = Math.max(0, prevPaid - revCents);
    item.paidAmount = Number((newPaid / 100).toFixed(2));
    item.paid = false;
    if (newPaid === 0) {
      delete item.paidAt;
      delete item.paidTxId;
    }
    count++;
  });
  return count;
}

function requestDeleteTx(id) {
  const tx = appState.transactions.find(t => t.id === id);
  if (!tx) return;
  if (isCardBillPayment(tx) && Array.isArray(tx.settledAllocations) && tx.settledAllocations.length > 0) {
    openConfirmModal({
      title: 'Desfazer pagamento de fatura (F7)',
      message: `Excluir "${tx.description}" (${formatBRL(tx.amount)}) também reabrirá ${tx.settledAllocations.length} compra(s)/parcela(s) quitadas ou abatidas e recalculará o limite utilizado do cartão.`,
      confirmLabel: 'Excluir e reverter',
      onConfirm: () => {
        revertCardPayment(tx);
        appState.transactions = appState.transactions.filter(t => t.id !== id);
        saveState(true);
        renderStatement();
        if (activeTab === 'dashboard') renderDashboard();
        updateNotifBadge();
        showToast('Pagamento excluído e parcelas/limite revertidos!', 'info');
      }
    });
    return;
  }
  if (tx.seriesId) {
    pendingSeriesTx = tx;
    document.getElementById('modal-series-action').classList.remove('hidden');
  } else {
    appState.transactions = appState.transactions.filter(t => t.id !== id);
    if ((tx.nfceKey || Number(tx.nfceItemsCount || 0) > 0) && typeof maybeDeleteRemoteNfceItems === 'function') {
      maybeDeleteRemoteNfceItems(tx);
    }
    saveState(true);
    renderStatement();
    if (activeTab === 'dashboard') renderDashboard();
    updateNotifBadge();
    showToast('Lançamento excluído.', 'info');
  }
}

function executeSeriesAction(scope) {
  if (!pendingSeriesTx) return;
  const target = pendingSeriesTx;
  const toRemove = appState.transactions.filter(t => {
    if (scope === 'one') return t.id === target.id;
    if (scope === 'future') return t.seriesId === target.seriesId && t.date >= target.date;
    if (scope === 'all') return t.seriesId === target.seriesId;
    return false;
  });
  toRemove.forEach(t => { if (isCardBillPayment(t)) revertCardPayment(t); });
  const removeIds = new Set(toRemove.map(t => t.id));
  appState.transactions = appState.transactions.filter(t => !removeIds.has(t.id));
  if (typeof maybeDeleteRemoteNfceItemsBatch === 'function') {
    maybeDeleteRemoteNfceItemsBatch(toRemove);
  }
  closeSeriesModal();
  saveState(true);
  renderStatement();
  if (activeTab === 'dashboard') renderDashboard();
  updateNotifBadge();
  showToast('Exclusão aplicada conforme escolhido.', 'info');
}

function closeSeriesModal() {
  pendingSeriesTx = null;
  document.getElementById('modal-series-action').classList.add('hidden');
}

function populateEditSubcategories(selectedCode) {
  const grpName = document.getElementById('edit-tx-group').value;
  const g = appState.categories.find(c => c.group === grpName);
  const subSel = document.getElementById('edit-tx-sub');
  subSel.innerHTML = g ? g.items.map(i => `<option value="${escapeHtml(i.code)}|${escapeHtml(i.name)}">${escapeHtml(i.code)} — ${escapeHtml(i.name)}</option>`).join('') : '';
  if (selectedCode) {
    const match = Array.from(subSel.options).find(o => o.value.startsWith(selectedCode + '|'));
    if (match) subSel.value = match.value;
  }
}

function toggleEditCardSelect() {
  const pay = document.getElementById('edit-tx-payment').value;
  const isCardPay = !isInvestTx({ type: editingTxType }) && (pay === 'CC' || pay === 'PC');
  document.getElementById('edit-tx-card-wrap').classList.toggle('hidden', !isCardPay || appState.cards.length === 0);
  const pdWrap = document.getElementById('edit-tx-purchase-date-wrap');
  if (pdWrap) pdWrap.classList.toggle('hidden', !isCardPay);
}

function openEditTx(id) {
  const tx = appState.transactions.find(t => t.id === id);
  if (!tx) return;
  editingTxType = tx.type;
  const isInv = isInvestTx(tx);
  const isF7Alloc = isCardBillPayment(tx) && Array.isArray(tx.settledAllocations) && tx.settledAllocations.length > 0;
  const isCCPaid = isCardPurchase(tx) && (tx.paid || Number(tx.paidAmount || 0) > 0);

  document.getElementById('edit-tx-id').value = tx.id;
  document.getElementById('edit-tx-desc').value = tx.description || '';
  const amtInput = document.getElementById('edit-tx-amount');
  amtInput.value = Number(tx.amount || 0).toFixed(2);
  amtInput.disabled = isF7Alloc;
  amtInput.classList.toggle('bg-slate-100', isF7Alloc);
  amtInput.classList.toggle('text-slate-500', isF7Alloc);
  document.getElementById('edit-tx-date').value = tx.date || getTodayStr();

  document.getElementById('edit-tx-cat-wrap').classList.toggle('hidden', isInv || isF7Alloc);
  document.getElementById('edit-tx-status-wrap').classList.toggle('hidden', isInv);
  document.getElementById('edit-tx-payment-label').textContent = isInv ? 'Origem / Destino' : 'Meio de Pagamento';

  const guarWrap = document.getElementById('edit-tx-guaranteed-card-wrap');
  if (guarWrap) {
    guarWrap.classList.toggle('hidden', !isInv);
    if (isInv) populateGuaranteedCardDropdown('edit-tx-guaranteed-card', tx.guaranteedCardId || '');
  }

  const paidNote = document.getElementById('edit-tx-paid-note');
  if (paidNote) {
    if (isF7Alloc) {
      paidNote.textContent = `Este pagamento F7 está vinculado a ${tx.settledAllocations.length} compra(s)/parcela(s). O valor está travado para manter a consistência — para alterá-lo, exclua este F7 (ele reabrirá o limite) e lance novamente.`;
      paidNote.classList.remove('hidden');
    } else if (isCCPaid) {
      paidNote.textContent = `Atenção: esta compra já possui ${formatBRL(getTxPaidCents(tx) / 100)} quitado(s)/abatido(s) em fatura.`;
      paidNote.classList.remove('hidden');
    } else {
      paidNote.classList.add('hidden');
      paidNote.textContent = '';
    }
  }

  const paySel = document.getElementById('edit-tx-payment');
  if (isInv) {
    paySel.innerHTML = '<option value="TR">Conta Corrente (TR / PIX)</option><option value="DI">Dinheiro / Carteira (DI)</option>';
    paySel.value = tx.payment === 'DI' ? 'DI' : 'TR';
  } else {
    const grpSel = document.getElementById('edit-tx-group');
    const availGroups = appState.categories.filter(c => c.type === tx.type);
    grpSel.innerHTML = availGroups.map(g => `<option value="${escapeHtml(g.group)}">${escapeHtml(g.group)}</option>`).join('');
    if (availGroups.some(g => g.group === tx.group)) grpSel.value = tx.group;
    populateEditSubcategories(tx.code);

    const methods = PAYMENT_METHODS.filter(m => m.type === tx.type && (!isF7Alloc || (m.code !== 'CC' && m.code !== 'PC')));
    paySel.innerHTML = methods.map(m => `<option value="${escapeHtml(m.code)}">${escapeHtml(m.label)}</option>`).join('');
    if (methods.some(m => m.code === tx.payment)) paySel.value = tx.payment;

    document.getElementById('edit-tx-status').value = tx.status === 'pending' ? 'pending' : 'confirmed';
  }

  const cardSel = document.getElementById('edit-tx-card');
  cardSel.innerHTML = appState.cards.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
  if (tx.cardId && appState.cards.some(c => c.id === tx.cardId)) cardSel.value = tx.cardId;
  const pdEl = document.getElementById('edit-tx-purchase-date');
  if (pdEl) pdEl.value = tx.purchaseDate || '';
  toggleEditCardSelect();

  const scopeWrap = document.getElementById('edit-tx-scope-wrap');
  if (tx.seriesId) {
    scopeWrap.classList.remove('hidden');
    const radioOne = scopeWrap.querySelector('input[value="one"]');
    if (radioOne) radioOne.checked = true;
  } else {
    scopeWrap.classList.add('hidden');
  }
  document.getElementById('modal-edit-tx').classList.remove('hidden');
  lucide.createIcons();
}

function closeEditModal() {
  document.getElementById('modal-edit-tx').classList.add('hidden');
}

function submitEditTx(e) {
  e.preventDefault();
  const id = document.getElementById('edit-tx-id').value;
  const newDesc = document.getElementById('edit-tx-desc').value.trim();
  const newAmount = parseFloat(document.getElementById('edit-tx-amount').value);
  const newDate = document.getElementById('edit-tx-date').value;
  const target = appState.transactions.find(t => t.id === id);
  if (!target || isNaN(newAmount) || newAmount <= 0) return;

  const isInv = isInvestTx(target);
  const isF7Alloc = isCardBillPayment(target) && Array.isArray(target.settledAllocations) && target.settledAllocations.length > 0;
  const finalAmount = isF7Alloc ? Number(target.amount) : newAmount;
  const newPayment = document.getElementById('edit-tx-payment').value || target.payment;
  let newGroup = target.group, newCode = target.code, newSubgroup = target.subgroup;
  if (!isInv && !isF7Alloc) {
    newGroup = document.getElementById('edit-tx-group').value || target.group;
    const subVal = document.getElementById('edit-tx-sub').value || '';
    if (subVal.includes('|')) {
      [newCode, newSubgroup] = subVal.split('|');
    }
  }
  const isCardPay = !isInv && !isF7Alloc && (newPayment === 'CC' || newPayment === 'PC');
  const newCardId = isCardPay ? (document.getElementById('edit-tx-card').value || target.cardId || null) : (isF7Alloc ? target.cardId : null);
  const newPurchaseDate = isCardPay ? (document.getElementById('edit-tx-purchase-date')?.value || '') : '';
  const newGuarCardId = isInv ? (document.getElementById('edit-tx-guaranteed-card')?.value || '') : '';
  const newStatus = isInv ? 'confirmed' : document.getElementById('edit-tx-status').value;

  if (isCardPay && target.paidAmount && Math.round(finalAmount * 100) < Math.round(Number(target.paidAmount) * 100)) {
    showToast(`Valor não pode ser menor que o já quitado (${formatBRL(target.paidAmount)}).`, 'error');
    return;
  }

  const scopeInput = document.querySelector('input[name="edit-scope"]:checked');
  const scope = target.seriesId && scopeInput ? scopeInput.value : 'one';
  const origDate = target.date;
  const newDay = parseInt((newDate || '').split('-')[2] || target.dueDay || '1', 10);

  const applyFields = (t) => {
    t.description = newDesc;
    t.amount = finalAmount;
    t.payment = newPayment;
    t.group = newGroup;
    t.code = newCode;
    t.subgroup = newSubgroup;
    if (isCardPay && newCardId) {
      t.cardId = newCardId;
      if (newPurchaseDate) t.purchaseDate = newPurchaseDate;
      const pCents = Math.round(Number(t.paidAmount || 0) * 100);
      if (pCents > 0) t.paid = pCents >= Math.round(finalAmount * 100);
    } else if (isF7Alloc) {
      if (newCardId) t.cardId = newCardId;
    } else {
      delete t.cardId;
      if (isInv) {
        if (newGuarCardId) t.guaranteedCardId = newGuarCardId;
        else delete t.guaranteedCardId;
      }
    }
    const txMonth = (t.date || '').slice(0, 7);
    t.date = t.id === target.id ? newDate : makeDateInMonth(txMonth, newDay);
    t.dueDay = newDay;
    if (t.id === target.id) t.status = newStatus;
  };

  if (scope === 'one') {
    applyFields(target);
  } else {
    appState.transactions.forEach(t => {
      const match = scope === 'all'
        ? t.seriesId === target.seriesId
        : (t.seriesId === target.seriesId && t.date >= origDate);
      if (match) applyFields(t);
    });
  }

  saveState(true);
  closeEditModal();
  renderStatement();
  if (activeTab === 'dashboard') renderDashboard();
  if (activeTab === 'config') renderConfigAll();
  updateNotifBadge();
  showToast(scope === 'one' ? 'Lançamento atualizado!' : 'Série atualizada com sucesso!');
}

// ==================== SIMULADOR (MULTI-MÊS) ====================
function normalizeMonth(dateStr) {
  if (!dateStr) return '';
  const s = String(dateStr).trim();
  if (/^\d{4}-\d{2}/.test(s)) return s.slice(0, 7);
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}`;
  return '';
}

function syncSimLoanDefaultMonth() {
  const type = document.getElementById('sim-type').value;
  const startVal = document.getElementById('sim-start-month').value || getCurrentMonthStr();
  const firstPayEl = document.getElementById('sim-loan-first-month');
  if (type === 'loan' && firstPayEl && !simLoanFirstMonthTouched) {
    firstPayEl.value = addMonths(startVal, 1);
  }
}

function updateSimLoanPreview() {
  const prevEl = document.getElementById('sim-loan-preview');
  if (!prevEl || document.getElementById('sim-type').value !== 'loan') return;
  const principal = parseFloat(document.getElementById('sim-amount').value || '0');
  const qty = Math.max(0, parseInt(document.getElementById('sim-inst').value || '0', 10));
  const instVal = parseFloat(document.getElementById('sim-loan-inst-val').value || '0');
  if (principal > 0 && qty > 0 && instVal > 0) {
    const totalPaid = qty * instVal;
    const interest = totalPaid - principal;
    const pct = ((interest / principal) * 100).toFixed(1).replace('.', ',');
    const label = interest > 0.005 ? `Juros estimados: ${formatBRL(interest)} (+${pct}%)`
      : interest < -0.005 ? `Desconto: ${formatBRL(Math.abs(interest))}`
      : 'Sem juros';
    prevEl.innerHTML = `Total a pagar (${qty}x): <strong>${formatBRL(totalPaid)}</strong><br><span class="${interest > 0.005 ? 'text-rose-700' : 'text-emerald-700'}">${label}</span>`;
  } else {
    prevEl.textContent = 'Informe o valor que entra em caixa, a quantidade e o valor das parcelas para ver o custo total estimado.';
  }
}

function toggleSimInstallments() {
  const type = document.getElementById('sim-type').value;
  const amountLabel = document.getElementById('sim-amount-label');
  const startLabel = document.getElementById('sim-start-label');
  const instLabel = document.getElementById('sim-inst-label');
  const loanFields = document.getElementById('sim-loan-fields');
  const loanInstInput = document.getElementById('sim-loan-inst-val');
  const loanFirstInput = document.getElementById('sim-loan-first-month');
  const hint = document.getElementById('sim-hint');
  const descInput = document.getElementById('sim-desc');

  const isLoan = type === 'loan';
  loanFields.classList.toggle('hidden', !isLoan);
  loanInstInput.required = isLoan;
  loanFirstInput.required = isLoan;

  if (type === 'loan') {
    amountLabel.textContent = 'Entrada em Caixa (R$)';
    startLabel.textContent = 'Mês da Entrada';
    instLabel.textContent = 'Qtd. Parcelas';
    descInput.placeholder = 'Ex: Empréstimo Banco X, Capital...';
    hint.innerHTML = 'O <strong>Empréstimo</strong> entra como receita no <em>Mês da Entrada</em> e gera as parcelas como despesa a partir do <em>Mês da 1ª Parcela</em>.';
    if (!loanFirstInput.value || !simLoanFirstMonthTouched) {
      loanFirstInput.value = addMonths(document.getElementById('sim-start-month').value || getCurrentMonthStr(), 1);
    }
    updateSimLoanPreview();
  } else if (type === 'income') {
    amountLabel.textContent = 'Valor Mensal (R$)';
    startLabel.textContent = 'Mês de Início';
    instLabel.textContent = 'Meses';
    descInput.placeholder = 'Ex: Renda extra, Freela...';
    hint.innerHTML = 'Para <strong>Receita</strong>, informe o valor mensal e por quantos meses repetir (ou <code>1</code> para apenas o mês escolhido).';
  } else if (type === 'cut') {
    amountLabel.textContent = 'Corte Mensal (R$)';
    startLabel.textContent = 'Mês de Início';
    instLabel.textContent = 'Meses';
    descInput.placeholder = 'Ex: Cancelar assinatura, Economia luz...';
    hint.innerHTML = 'Para <strong>Corte de Gasto</strong>, informe a economia mensal e por quantos meses simular.';
  } else {
    amountLabel.textContent = 'Valor Total (R$)';
    startLabel.textContent = 'Mês de Início';
    instLabel.textContent = 'Parcelas';
    descInput.placeholder = 'Ex: Sofá novo, Viagem...';
    hint.innerHTML = 'Para <strong>Despesa</strong>, o valor total é dividido igualmente entre as parcelas (com ajuste exato de centavos na 1ª parcela).';
  }
}

function addSimItem(e) {
  e.preventDefault();
  const type = document.getElementById('sim-type').value;
  const desc = document.getElementById('sim-desc').value.trim();
  const amount = parseFloat(document.getElementById('sim-amount').value);
  const startMonth = document.getElementById('sim-start-month').value || getCurrentMonthStr();
  const inst = Math.max(1, Math.min(120, parseInt(document.getElementById('sim-inst').value || '1', 10)));

  if (isNaN(amount) || amount <= 0) {
    showToast('Informe um valor válido maior que zero.', 'error');
    return;
  }

  if (type === 'loan') {
    const instVal = parseFloat(document.getElementById('sim-loan-inst-val').value);
    const firstPayMonth = document.getElementById('sim-loan-first-month').value || addMonths(startMonth, 1);
    if (isNaN(instVal) || instVal <= 0) {
      showToast('Informe o valor de cada parcela do empréstimo.', 'error');
      return;
    }
    simItems.push({
      id: 'sim_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      type: 'loan',
      desc,
      amount,
      startMonth,
      installments: inst,
      installmentValue: instVal,
      firstInstallmentMonth: firstPayMonth,
      monthlyImpact: instVal
    });
    document.getElementById('sim-loan-inst-val').value = '';
    simLoanFirstMonthTouched = false;
    document.getElementById('sim-loan-first-month').value = addMonths(startMonth, 1);
  } else {
    const monthlyImpact = type === 'expense' ? Number((amount / inst).toFixed(2)) : amount;
    simItems.push({
      id: 'sim_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      type, desc, amount,
      startMonth,
      installments: inst,
      monthlyImpact
    });
  }

  document.getElementById('sim-desc').value = '';
  document.getElementById('sim-amount').value = '';
  document.getElementById('sim-inst').value = '1';
  updateSimLoanPreview();
  renderSimulator();
  showToast('Cenário adicionado à projeção!');
}

function removeSimItem(id) {
  simItems = simItems.filter(i => i.id !== id);
  renderSimulator();
}

function clearSimItems() {
  simItems = [];
  renderSimulator();
  showToast('Simulação limpa.', 'info');
}

function simMonthDelta(item, targetMonth) {
  if (item.type === 'loan') {
    const entryDiff = monthDiff(item.startMonth, targetMonth);
    const firstPay = item.firstInstallmentMonth || addMonths(item.startMonth, 1);
    const payDiff = monthDiff(firstPay, targetMonth);
    const inc = entryDiff === 0 ? Number(item.amount || 0) : 0;
    const exp = (payDiff >= 0 && payDiff < item.installments) ? Number(item.installmentValue || 0) : 0;
    return { inc, exp };
  }
  const diff = monthDiff(item.startMonth, targetMonth);
  if (diff < 0 || diff >= item.installments) return { inc: 0, exp: 0 };
  if (item.type === 'income') return { inc: Number(item.amount || 0), exp: 0 };
  if (item.type === 'expense') {
    const { baseCents, remainderCents } = splitCents(item.amount, item.installments);
    const cents = diff === 0 ? baseCents + remainderCents : baseCents;
    return { inc: 0, exp: cents / 100 };
  }
  return { inc: 0, exp: -Number(item.amount || 0) };
}

function renderSimulator() {
  const simPicker = document.getElementById('sim-month-picker');
  const dashPicker = document.getElementById('dash-month-picker');
  const startInput = document.getElementById('sim-start-month');

  if (simPicker && !simPicker.value) {
    simPicker.value = (dashPicker && dashPicker.value) ? dashPicker.value : getCurrentMonthStr();
  }
  const baseMonth = (simPicker && simPicker.value) || getCurrentMonthStr();
  if (startInput && !startInput.value) startInput.value = baseMonth;

  const horizon = parseInt((document.getElementById('sim-horizon') && document.getElementById('sim-horizon').value) || '12', 10);

  const labels = [], realBalances = [], simBalances = [];
  let baseRealInc = 0, baseRealExp = 0, baseSimInc = 0, baseSimExp = 0;
  let tableHtml = '';

  for (let i = 0; i < horizon; i++) {
    const m = addMonths(baseMonth, i);
    let rI = 0, rE = 0;
    (appState.transactions || []).filter(t => normalizeMonth(t.date) === m).forEach(t => {
      if (isInvestTx(t) || isInternalTransfer(t) || isCardBillPayment(t)) return;
      const val = Number(t.amount) || 0;
      if (t.type === 'income') rI += val;
      else rE += val;
    });

    let dI = 0, dE = 0;
    simItems.forEach(item => {
      const d = simMonthDelta(item, m);
      dI += d.inc;
      dE += d.exp;
    });

    const sI = rI + dI;
    const sE = Math.max(0, rE + dE);
    const rB = rI - rE;
    const sB = sI - sE;
    const impact = sB - rB;

    if (i === 0) {
      baseRealInc = rI; baseRealExp = rE;
      baseSimInc = sI; baseSimExp = sE;
    }

    labels.push(monthLabel(m));
    realBalances.push(rB);
    simBalances.push(sB);

    const statusBadge = sB >= 0
      ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Azul</span>'
      : '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">Déficit</span>';

    tableHtml += `
      <tr>
        <td class="py-2 pr-3 font-bold text-slate-800 whitespace-nowrap">${monthLabel(m)}</td>
        <td class="py-2 px-2 text-right font-semibold whitespace-nowrap ${rB >= 0 ? 'text-slate-700' : 'text-rose-700'}">${formatBRL(rB)}</td>
        <td class="py-2 px-2 text-right font-semibold whitespace-nowrap text-emerald-700">${formatBRL(sI)}</td>
        <td class="py-2 px-2 text-right font-semibold whitespace-nowrap text-rose-700">${formatBRL(sE)}</td>
        <td class="py-2 px-2 text-right font-semibold whitespace-nowrap ${impact >= 0 ? 'text-emerald-700' : 'text-rose-700'}">${impact >= 0 ? '+' : ''}${formatBRL(impact)}</td>
        <td class="py-2 px-2 text-right font-extrabold whitespace-nowrap ${sB >= 0 ? 'text-indigo-900' : 'text-rose-700'}">${formatBRL(sB)}</td>
        <td class="py-2 pl-2 text-center">${statusBadge}</td>
      </tr>
    `;
  }

  document.getElementById('sim-projection-tbody').innerHTML = tableHtml;

  const baseRB = baseRealInc - baseRealExp;
  const baseSB = baseSimInc - baseSimExp;
  document.getElementById('sim-real-inc').textContent = formatBRL(baseRealInc);
  document.getElementById('sim-real-exp').textContent = formatBRL(baseRealExp);
  document.getElementById('sim-real-bal').textContent = formatBRL(baseRB);
  document.getElementById('sim-new-inc').textContent = formatBRL(baseSimInc);
  document.getElementById('sim-new-exp').textContent = formatBRL(baseSimExp);
  document.getElementById('sim-new-bal').textContent = formatBRL(baseSB);
  document.getElementById('sim-diff-badge').textContent = `Impacto no mês base (${monthLabel(baseMonth)}): ${baseSB - baseRB >= 0 ? '+' : ''}${formatBRL(baseSB - baseRB)}`;
  document.getElementById('print-subtitle').textContent = `Projeção de ${horizon} meses a partir de ${monthLabel(baseMonth)} • Gerado em ${new Date().toLocaleDateString('pt-BR')}`;

  document.getElementById('sim-items-list').innerHTML = simItems.length
    ? simItems.map(i => {
        if (i.type === 'loan') {
          const firstPay = i.firstInstallmentMonth || addMonths(i.startMonth, 1);
          const endPay = addMonths(firstPay, i.installments - 1);
          const totalPaid = i.installments * i.installmentValue;
          const interest = totalPaid - i.amount;
          const pct = i.amount > 0 ? ((interest / i.amount) * 100).toFixed(1).replace('.', ',') : '0,0';
          return `
            <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200">
              <div class="space-y-0.5">
                <div>
                  <strong class="text-indigo-700">[Empréstimo]</strong>
                  <span class="font-semibold text-slate-900 ml-1">${escapeHtml(i.desc)}</span>
                </div>
                <div class="text-[11px] text-slate-600">
                  Entrada: <strong class="text-emerald-700">+${formatBRL(i.amount)}</strong> (${monthLabel(i.startMonth)}) •
                  Parcelas: <strong class="text-rose-700">${i.installments}x de ${formatBRL(i.installmentValue)}</strong> (${monthLabel(firstPay)} até ${monthLabel(endPay)}) •
                  Total pago: <strong>${formatBRL(totalPaid)}</strong>
                  ${interest > 0.005 ? ` (<span class="text-rose-700">Juros: ${formatBRL(interest)} / +${pct}%</span>)` : ''}
                </div>
              </div>
              <button data-simid="${i.id}" onclick="removeSimItem(this.dataset.simid)" class="no-print text-rose-500 font-bold text-base px-1">&times;</button>
            </div>`;
        }
        const endMonth = addMonths(i.startMonth, i.installments - 1);
        const periodo = i.installments > 1 ? `${monthLabel(i.startMonth)} até ${monthLabel(endMonth)} (${i.installments}x)` : monthLabel(i.startMonth);
        const displayMonthly = i.type === 'expense' ? (splitCents(i.amount, i.installments).baseCents / 100) : i.amount;
        return `
          <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <strong class="${i.type === 'expense' ? 'text-rose-700' : 'text-emerald-700'}">${i.type === 'income' ? '[+ Receita]' : i.type === 'cut' ? '[+ Corte]' : '[- Dívida]'}</strong>
              <span class="font-semibold text-slate-800 ml-1">${escapeHtml(i.desc)}</span>
              <span class="text-slate-500 ml-1">• ${periodo}</span>
            </div>
            <div class="flex items-center gap-2">
              <strong>${formatBRL(displayMonthly)}/mês</strong>
              <button data-simid="${i.id}" onclick="removeSimItem(this.dataset.simid)" class="no-print text-rose-500 font-bold text-base px-1">&times;</button>
            </div>
          </div>`;
      }).join('')
    : '<p class="text-slate-400">Nenhum item simulado ainda.</p>';

  requestAnimationFrame(() => {
    if (charts.sim) charts.sim.destroy();
    charts.sim = new Chart(document.getElementById('chart-sim'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Saldo Real', data: realBalances, borderColor: '#94A3B8', backgroundColor: '#94A3B8', borderDash: [5, 5], tension: 0.25 },
          { label: 'Saldo Simulado', data: simBalances, borderColor: '#4F46E5', backgroundColor: 'rgba(79,70,229,0.12)', fill: true, tension: 0.25 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top' },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${formatBRL(ctx.parsed.y)}` } }
        }
      }
    });
  });

  lucide.createIcons();
}

// ==================== CONFIGURAÇÕES ====================
function isCurrentUserAdmin() {
  return !!(currentUser && currentUser.isAdmin);
}

function renderConfigAll() {
  const isAdmin = isCurrentUserAdmin();
  const badge = document.getElementById('cfg-role-badge');
  if (badge) {
    badge.textContent = isAdmin ? 'Administrador' : 'Membro (Somente leitura de usuários)';
    badge.className = isAdmin
      ? 'px-3 py-1 rounded-full text-xs font-bold bg-brand-100 text-brand-800'
      : 'px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600';
  }
  const addForm = document.getElementById('cfg-add-user-form');
  const nonAdminNote = document.getElementById('cfg-nonadmin-note');
  const resetBtn = document.getElementById('btn-reset-all');
  if (addForm) addForm.classList.toggle('hidden', !isAdmin);
  if (nonAdminNote) nonAdminNote.classList.toggle('hidden', isAdmin);
  if (resetBtn) resetBtn.classList.toggle('hidden', !isAdmin);

  document.getElementById('cfg-users-list').innerHTML = appState.users.map(u => {
    const canRemove = isAdmin && appState.users.length > 1 && u.id !== currentUser.id;
    return `
    <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex items-center gap-2.5">
        <div style="background:${escapeHtml(u.color || '#1D7A58')}" class="w-9 h-9 rounded-full flex items-center justify-center text-white">
          ${userAvatarSVG('w-5 h-5')}
        </div>
        <div>
          <strong class="text-sm text-slate-900">${escapeHtml(u.name)}</strong> ${u.isAdmin ? '<span class="px-1.5 py-0.5 rounded bg-brand-100 text-brand-700 text-[9px] font-bold">Admin</span>' : ''}
          <div class="text-slate-500">Conta Inicial: ${formatBRL(u.initBank)} • Carteira Inicial: ${formatBRL(u.initWallet)}</div>
        </div>
      </div>
      ${canRemove ? `<button data-uid="${escapeHtml(u.id)}" onclick="removeUser(this.dataset.uid)" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold">Remover</button>` : ''}
    </div>`;
  }).join('');

  document.getElementById('cfg-cc-owner').innerHTML = appState.users.map(u => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)}</option>`).join('');
  document.getElementById('cfg-cards-list').innerHTML = appState.cards.length ? appState.cards.map(c => {
    const owner = appState.users.find(u => u.id === c.ownerId);
    const li = getCardLimitInfo(c);
    const barCls = li.overLimit > 0 || li.pct >= 90 ? 'bg-rose-500' : li.pct >= 70 ? 'bg-amber-500' : 'bg-brand-600';
    const guarDetails = [];
    if (li.manualGuaranteed > 0) guarDetails.push(`manual ${formatBRL(li.manualGuaranteed)}`);
    if (li.linkedGuaranteed !== 0) guarDetails.push(`invest. ${formatBRL(li.linkedGuaranteed)}`);
    return `
      <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
        <div class="flex items-center justify-between gap-2">
          <strong class="text-sm text-slate-900 truncate">${escapeHtml(c.name)}</strong>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-cid="${escapeHtml(c.id)}" onclick="openEditCardModal(this.dataset.cid)" title="Editar cartão" class="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-brand-50">
              <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
            </button>
            <button type="button" data-cid="${escapeHtml(c.id)}" onclick="removeCard(this.dataset.cid)" title="Remover cartão" class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
        <div class="text-slate-500">Dono: ${owner ? escapeHtml(owner.name) : '-'} • Fech. dia ${c.closeDay} • Venc. dia ${c.dueDay}</div>
        <div class="text-[11px] text-slate-600">
          Limite Total: <strong>${formatBRL(li.totalLimit)}</strong>
          <span class="text-slate-500"> (Base ${formatBRL(li.baseLimit)}${li.guaranteedLimit > 0 ? ` + Garantido ${formatBRL(li.guaranteedLimit)}` : ''})</span>
          ${guarDetails.length ? `<div class="text-[10px] text-indigo-700 font-medium">Garantido: ${guarDetails.join(' + ')}</div>` : ''}
        </div>
        <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div style="width:${li.pct}%" class="h-full ${barCls} transition-all"></div>
        </div>
        <div class="flex justify-between font-semibold">
          <span>Utilizado: ${formatBRL(li.used)}</span>
          ${li.overLimit > 0
            ? `<span class="text-rose-700">Excedido: ${formatBRL(li.overLimit)}</span>`
            : `<span class="text-emerald-700">Disp: ${formatBRL(li.available)}</span>`}
        </div>
        <div class="pt-1 flex justify-end gap-1.5">
          <button type="button" data-cid="${escapeHtml(c.id)}" onclick="openCardInvoicesInStatement(this.dataset.cid, '')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-[11px] font-bold">Ver Faturas</button>
          <button type="button" data-cid="${escapeHtml(c.id)}" onclick="openPayInvoiceModal(this.dataset.cid, getCurrentMonthStr(), 'invoice')" class="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold">Pagar / Antecipar</button>
        </div>
      </div>
    `;
  }).join('') : '<p class="text-xs text-slate-400">Nenhum cartão cadastrado.</p>';

  document.getElementById('cfg-cat-group').innerHTML = appState.categories.map(c => `<option value="${escapeHtml(c.group)}">${escapeHtml(c.group)}</option>`).join('');
  document.getElementById('cfg-categories-list').innerHTML = appState.categories.map(g => `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
      <div class="font-bold text-xs text-slate-800 mb-1">${escapeHtml(g.group)}</div>
      <div class="flex flex-wrap gap-1">
        ${g.items.map(i => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]"><strong>${escapeHtml(i.code)}</strong> ${escapeHtml(i.name)} <button data-group="${escapeHtml(g.group)}" data-code="${escapeHtml(i.code)}" onclick="removeSubcategory(this.dataset.group, this.dataset.code)" title="Remover subcategoria" class="text-rose-500 font-bold">&times;</button></span>`).join('')}
      </div>
    </div>
  `).join('');
  lucide.createIcons();
}

function handleAddUser(e) {
  e.preventDefault();
  if (!isCurrentUserAdmin()) {
    showToast('Apenas Administradores podem adicionar usuários.', 'error');
    return;
  }
  const name = document.getElementById('cfg-u-name').value.trim();
  const pin = document.getElementById('cfg-u-pin').value.trim();
  if (!name) { showToast('Informe o nome do usuário.', 'error'); return; }
  if (!/^\d{6}$/.test(pin)) { showToast('O PIN deve conter exatamente 6 dígitos numéricos.', 'error'); return; }
  const u = {
    id: 'u_' + Date.now(),
    name, pin,
    color: document.getElementById('cfg-u-color').value,
    initBank: parseFloat(document.getElementById('cfg-u-bank').value || '0'),
    initWallet: parseFloat(document.getElementById('cfg-u-wallet').value || '0'),
    isAdmin: !!(document.getElementById('cfg-u-admin') && document.getElementById('cfg-u-admin').checked)
  };
  appState.users.push(u);
  saveState(true);
  document.getElementById('cfg-add-user-form').reset();
  renderConfigAll();
  showToast(`Usuário ${u.name} adicionado!`);
}
function removeUser(id) {
  if (!isCurrentUserAdmin()) {
    showToast('Apenas Administradores podem remover usuários.', 'error');
    return;
  }
  const target = appState.users.find(u => u.id === id);
  if (!target || target.id === currentUser.id) {
    showToast('Você não pode excluir o próprio usuário logado.', 'error');
    return;
  }
  openConfirmModal({
    title: 'Remover usuário',
    message: `Deseja remover "${target.name}"? Os lançamentos históricos já registrados serão mantidos.`,
    confirmLabel: 'Remover',
    onConfirm: () => {
      appState.users = appState.users.filter(u => u.id !== id);
      saveState(true);
      renderConfigAll();
      showToast(`Usuário ${target.name} removido.`);
    }
  });
}

function handleAddCard(e) {
  e.preventDefault();
  const closeDay = Math.min(31, Math.max(1, parseInt(document.getElementById('cfg-cc-close').value || '1', 10)));
  const dueDay = Math.min(31, Math.max(1, parseInt(document.getElementById('cfg-cc-due').value || '10', 10)));
  const guaranteedLimit = Math.max(0, parseFloat(document.getElementById('cfg-cc-guaranteed')?.value || '0') || 0);
  appState.cards.push({
    id: 'cc_' + Date.now(),
    name: document.getElementById('cfg-cc-name').value.trim(),
    ownerId: document.getElementById('cfg-cc-owner').value,
    limit: Math.max(0, parseFloat(document.getElementById('cfg-cc-limit').value || '0') || 0),
    guaranteedLimit,
    closeDay, dueDay
  });
  saveState(true);
  document.getElementById('cfg-cc-name').value = '';
  document.getElementById('cfg-cc-limit').value = '';
  if (document.getElementById('cfg-cc-guaranteed')) document.getElementById('cfg-cc-guaranteed').value = '0';
  renderConfigAll();
  populateGuaranteedCardDropdown('inv-guaranteed-card');
  lucide.createIcons();
  showToast('Cartão cadastrado!');
}

function openEditCardModal(cardId) {
  const card = appState.cards.find(c => c.id === cardId);
  if (!card) return;
  document.getElementById('edit-card-id').value = card.id;
  document.getElementById('edit-card-name').value = card.name || '';
  const ownerSel = document.getElementById('edit-card-owner');
  ownerSel.innerHTML = appState.users.map(u => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)}</option>`).join('');
  ownerSel.value = card.ownerId || (appState.users[0] ? appState.users[0].id : '');
  document.getElementById('edit-card-limit').value = Number(card.limit || 0).toFixed(2);
  document.getElementById('edit-card-guaranteed').value = Number(card.guaranteedLimit || 0).toFixed(2);
  document.getElementById('edit-card-close').value = Number(card.closeDay || 1);
  document.getElementById('edit-card-due').value = Number(card.dueDay || 10);

  const li = getCardLimitInfo(card);
  const linkedInfo = document.getElementById('edit-card-linked-info');
  if (linkedInfo) {
    if (li.linkedGuaranteed !== 0) {
      linkedInfo.textContent = `Investimentos vinculados como garantia: ${formatBRL(li.linkedGuaranteed)} (somado automaticamente ao limite garantido manual).`;
      linkedInfo.classList.remove('hidden');
    } else {
      linkedInfo.classList.add('hidden');
    }
  }
  document.getElementById('modal-edit-card').classList.remove('hidden');
  lucide.createIcons();
}

function closeEditCardModal() {
  document.getElementById('modal-edit-card').classList.add('hidden');
}

function submitEditCard(e) {
  e.preventDefault();
  const id = document.getElementById('edit-card-id').value;
  const card = appState.cards.find(c => c.id === id);
  if (!card) return;
  card.name = document.getElementById('edit-card-name').value.trim() || card.name;
  card.ownerId = document.getElementById('edit-card-owner').value || card.ownerId;
  card.limit = Math.max(0, parseFloat(document.getElementById('edit-card-limit').value || '0') || 0);
  card.guaranteedLimit = Math.max(0, parseFloat(document.getElementById('edit-card-guaranteed').value || '0') || 0);
  card.closeDay = Math.min(31, Math.max(1, parseInt(document.getElementById('edit-card-close').value || '1', 10)));
  card.dueDay = Math.min(31, Math.max(1, parseInt(document.getElementById('edit-card-due').value || '10', 10)));
  saveState(true);
  closeEditCardModal();
  renderConfigAll();
  populateGuaranteedCardDropdown('inv-guaranteed-card');
  if (activeTab === 'dashboard') renderDashboard();
  if (activeTab === 'statement') renderStatement();
  lucide.createIcons();
  showToast('Cartão atualizado!');
}
function removeCard(id) {
  const card = appState.cards.find(c => c.id === id);
  if (!card) return;
  openConfirmModal({
    title: 'Remover cartão',
    message: `Deseja remover o cartão "${card.name}"? As compras já lançadas continuarão no extrato.`,
    confirmLabel: 'Remover',
    onConfirm: () => {
      appState.cards = appState.cards.filter(c => c.id !== id);
      saveState(true);
      renderConfigAll();
      populateGuaranteedCardDropdown('inv-guaranteed-card');
      showToast(`Cartão ${card.name} removido.`);
    }
  });
}

function addCustomSubcategory(e) {
  e.preventDefault();
  const g = appState.categories.find(c => c.group === document.getElementById('cfg-cat-group').value);
  const code = document.getElementById('cfg-cat-code').value.trim().toUpperCase();
  const name = document.getElementById('cfg-cat-name').value.trim();
  if (!g || g.items.some(i => i.code === code)) { showToast('Código já existe.', 'error'); return; }
  g.items.push({ code, name });
  saveState(true);
  document.getElementById('cfg-cat-code').value = '';
  document.getElementById('cfg-cat-name').value = '';
  renderConfigAll();
}
function removeSubcategory(gn, code) {
  const g = appState.categories.find(c => c.group === gn);
  const item = g && g.items.find(i => i.code === code);
  if (!item) return;
  openConfirmModal({
    title: 'Remover subcategoria',
    message: `Remover "${item.code} — ${item.name}" do grupo "${gn}"?`,
    confirmLabel: 'Remover',
    onConfirm: () => {
      g.items = g.items.filter(i => i.code !== code);
      saveState(true);
      renderConfigAll();
      showToast('Subcategoria removida.');
    }
  });
}

// ==================== CLOUD, LINK DE CONVITE & BACKUP ====================
function saveScriptUrl() {
  appState.scriptUrl = document.getElementById('cfg-script-url').value.trim();
  saveState(false, false); updateCloudBadge(); showToast('URL salva!');
}
function copyFamilyInviteLink() {
  const url = (document.getElementById('cfg-script-url').value || appState.scriptUrl || '').trim();
  if (!url) {
    showToast('Salve primeiro a URL /exec do Google Apps Script.', 'error');
    return;
  }
  const base = window.location.origin + window.location.pathname;
  const inviteLink = `${base}?api=${encodeURIComponent(url)}`;
  copyTextToClipboard(inviteLink, 'Link de convite copiado! Envie para sua família.');
}
function updateCloudBadge() {
  const b = document.getElementById('cloud-status-badge');
  b.textContent = appState.scriptUrl ? 'Nuvem conectada' : 'Salvo localmente';
  b.className = appState.scriptUrl ? 'text-[11px] font-semibold text-emerald-600' : 'text-[11px] font-medium text-slate-500';
}
async function testCloudConnection() {
  if (!appState.scriptUrl) return showToast('Configure a URL primeiro.', 'error');
  try {
    const j = await (await fetch(`${appState.scriptUrl}?action=ping`)).json();
    if (!j.ok) return showToast('Resposta inválida.', 'error');
    if (j.version >= 4 && j.nfce && j.nfceItems) {
      showToast(`Conexão OK! (Code.gs v${j.version} — NFC-e e Itens ativos)`);
    } else if (j.version >= 3 && j.nfce) {
      showToast(`Conexão OK (v${j.version}). Atualize o Code.gs para v4 para ativar Itens_NFCe.`, 'info');
    } else {
      showToast(`Conexão OK, mas o Code.gs está antigo (v${j.version || 1}). Atualize para v4.`, 'info');
    }
  } catch { showToast('Erro de conexão.', 'error'); }
}
async function pullFromCloud(silent = false) {
  if (!appState.scriptUrl) { if (!silent) showToast('Configure a URL primeiro.', 'error'); return; }
  if (silent && (isPulling || isPushing)) return;
  isPulling = true;
  try {
    let j = null;

    if (silent) {
      // Check leve de updatedAt: evita baixar o JSON inteiro quando nada mudou
      const metaRes = await fetch(`${appState.scriptUrl}?action=meta`);
      const metaJson = await metaRes.json();
      if (!metaJson || !metaJson.ok) return;

      if (typeof metaJson.updatedAt === 'number') {
        if (metaJson.empty) return;
        const localAt = Number(appState.updatedAt || 0);
        if (metaJson.updatedAt > 0 && lastCloudSig !== '' && metaJson.updatedAt <= localAt) {
          return;
        }
      } else if (metaJson.data) {
        // Compatibilidade com Code.gs antigo que ignora action=meta e já retorna data
        j = metaJson;
      } else {
        return;
      }
    }

    if (!j) {
      const res = await fetch(`${appState.scriptUrl}?action=load`);
      j = await res.json();
    }

    if (j.ok && j.data) {
      const incoming = sanitizeIncomingState(j.data, appState.scriptUrl);
      const localAt = Number(appState.updatedAt || 0);
      const cloudAt = Number(incoming.updatedAt || 0);

      // Em sync silencioso, evita sobrescrever alterações locais mais recentes
      if (silent && cloudAt > 0 && localAt > cloudAt) {
        return;
      }

      const newSig = getStateSignature(incoming);
      const changed = newSig !== lastCloudSig;
      if (silent && !changed) return;

      const prevTxIds = new Set((appState.transactions || []).map(t => t.id));
      appState = incoming;
      saveState(false, false);

      if (currentUser) {
        // Atualiza referência do usuário logado ou desloga se tiver sido removido
        const refreshedUser = appState.users.find(u => u.id === currentUser.id);
        if (!refreshedUser) {
          showToast('Seu usuário foi removido por um administrador.', 'error');
          logout();
          return;
        }
        currentUser = refreshedUser;
        const nameEl = document.getElementById('header-user-name');
        if (nameEl) nameEl.textContent = currentUser.name;
        const launchLabel = document.getElementById('launch-user-label');
        if (launchLabel) launchLabel.textContent = currentUser.name;

        // Notifica movimentações novas lançadas por outro membro da família
        if (silent && prevTxIds.size > 0 && 'Notification' in window && Notification.permission === 'granted') {
          const newOtherTxs = appState.transactions.filter(t => !prevTxIds.has(t.id) && t.userId !== currentUser.id);
          newOtherTxs.slice(0, 2).forEach(t => {
            sendBrowserNotification(`Novo lançamento — ${t.userName}`, `${t.description}: ${formatBRL(t.amount)}`, `txnew:${t.id}`);
          });
        }

        // Re-renderiza apenas a aba visível, evitando perder foco ou seleções em Config
        const cfgActive = document.activeElement && document.getElementById('tab-config')?.contains(document.activeElement);
        if (activeTab === 'dashboard') renderDashboard();
        else if (activeTab === 'statement') { populateFilterDropdowns(); renderStatement(); }
        else if (activeTab === 'simulator') renderSimulator();
        else if (activeTab === 'config' && (!silent || !cfgActive)) renderConfigAll();
        else if (activeTab === 'launch' && !silent) populateCardFormDropdowns();

        updateNotifBadge();
        checkAndSendDueNotifications();
      }
      if (!silent) showToast('Sincronizado da nuvem!');
    }
  } catch {
    if (!silent) showToast('Erro ao baixar dados.', 'error');
  } finally {
    isPulling = false;
  }
}

async function pushToCloud(silent = false) {
  if (!appState.scriptUrl) return;
  isPushing = true;
  try {
    await fetch(appState.scriptUrl, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ data: appState })
    });
    lastCloudSig = getStateSignature(appState);
    if (!silent) showToast('Enviado para a nuvem!');
  } catch {
    if (!silent) showToast('Erro ao enviar.', 'error');
  } finally {
    isPushing = false;
  }
}

function exportBackupJSON() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `orcamento-familiar-backup-${getTodayStr()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Backup exportado!');
}

function importBackupJSON(e) {
  const input = e.target;
  const f = input.files && input.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users) || !Array.isArray(parsed.transactions)) {
        throw new Error('Estrutura inválida');
      }
      appState = sanitizeIncomingState(parsed, parsed.scriptUrl || appState.scriptUrl || '');
      saveState(false, true);
      if (currentUser) {
        const refreshedUser = appState.users.find(u => u.id === currentUser.id);
        if (!refreshedUser) {
          logout();
        } else {
          currentUser = refreshedUser;
          renderDashboard();
          populateFilterDropdowns();
          renderStatement();
          renderSimulator();
          renderConfigAll();
          updateNotifBadge();
        }
      }
      showToast('Backup restaurado!');
    } catch {
      showToast('Arquivo JSON inválido ou incompatível.', 'error');
    } finally {
      input.value = '';
    }
  };
  r.readAsText(f);
}

function confirmClearAllData() {
  if (!isCurrentUserAdmin()) {
    showToast('Apenas Administradores podem resetar todos os dados.', 'error');
    return;
  }
  openConfirmModal({
    title: 'Resetar todos os dados',
    message: 'Isso apagará todos os usuários, cartões e lançamentos salvos neste dispositivo. Esta ação não pode ser desfeita (faça backup JSON antes).',
    confirmLabel: 'Apagar tudo',
    onConfirm: () => {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LAST_USER_KEY);
      localStorage.removeItem(READ_NOTIFS_KEY);
      localStorage.removeItem(SENT_NOTIFS_KEY);
      appState = loadState();
      lastCloudSig = '';
      logout();
      showToast('Dados locais apagados.', 'info');
    }
  });
}


// ==================== INVESTIMENTOS, NOTIFICAÇÕES & AUTO-SUGESTÃO DE FATURA ====================
function computeCardInvoiceMonth(card, pDate) {
  const safeDate = pDate || getTodayStr();
  if (!card) return safeDate.slice(0, 7);
  const parts = safeDate.split('-').map(Number);
  const day = parts[2] || 1;
  const baseMonth = safeDate.slice(0, 7);
  const rawClose = Math.min(31, Math.max(1, Number(card.closeDay || 1)));
  const effectiveClose = Math.min(rawClose, daysInMonthStr(baseMonth));
  const dueDay = Number(card.dueDay || 1);
  // Compra no dia do fechamento ou depois cai no próximo ciclo (ajustado para meses curtos)
  let invoiceMonth = day >= effectiveClose ? addMonths(baseMonth, 1) : baseMonth;
  // Cartões que fecham no fim do mês e vencem no início do seguinte (dueDay < closeDay)
  if (dueDay < rawClose) invoiceMonth = addMonths(invoiceMonth, 1);
  return invoiceMonth;
}

function suggestCardFirstMonth() {
  const cardId = document.getElementById('card-select')?.value;
  const pDate = document.getElementById('card-purchase-date')?.value || getTodayStr();
  const firstMonthEl = document.getElementById('card-first-month');
  if (cardId && firstMonthEl) {
    const card = appState.cards.find(c => c.id === cardId);
    if (card) firstMonthEl.value = computeCardInvoiceMonth(card, pDate);
  }
  updateCardFormPreviews();
}

function updateCardFormPreviews() {
  const cardId = document.getElementById('card-select')?.value;
  const liveInfo = document.getElementById('card-live-info');
  const prevEl = document.getElementById('card-installment-preview');
  const card = appState.cards.find(c => c.id === cardId);

  const valMode = document.getElementById('card-val-mode')?.value || 'total';
  const rawVal = parseFloat(document.getElementById('card-amount')?.value || '0') || 0;
  const currInst = Math.max(1, parseInt(document.getElementById('card-curr-inst')?.value || '1', 10));
  const totalInst = Math.max(currInst, parseInt(document.getElementById('card-total-inst')?.value || '1', 10));
  const firstMonth = document.getElementById('card-first-month')?.value || getCurrentMonthStr();

  if (liveInfo) {
    if (!card) {
      liveInfo.classList.add('hidden');
    } else {
      const li = getCardLimitInfo(card);
      const { baseCents, remainderCents } = valMode === 'total'
        ? splitCents(rawVal, totalInst)
        : { baseCents: Math.round(rawVal * 100), remainderCents: 0 };
      let launchCents = 0;
      for (let p = currInst; p <= totalInst; p++) {
        launchCents += (p === totalInst ? baseCents + remainderCents : baseCents);
      }
      const overWarn = launchCents > Math.round(li.available * 100)
        ? `<div class="text-rose-700 font-bold mt-1">⚠ Esta compra (${formatBRL(launchCents / 100)}) ultrapassa o limite disponível em ${formatBRL((launchCents - Math.round(li.available * 100)) / 100)}.</div>`
        : '';
      liveInfo.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span>Fech. dia <strong>${card.closeDay}</strong> (melhor dia: <strong>${card.closeDay}</strong>) • Venc. dia <strong>${card.dueDay}</strong></span>
          <span>Disp: <strong class="${li.available > 0 ? 'text-emerald-700' : 'text-rose-700'}">${formatBRL(li.available)}</strong> / ${formatBRL(li.totalLimit)}${li.guaranteedLimit > 0 ? ` <span class="text-indigo-700">(incl. ${formatBRL(li.guaranteedLimit)} gar.)</span>` : ''}</span>
        </div>${overWarn}`;
      liveInfo.classList.remove('hidden');
    }
  }

  if (prevEl) {
    if (!card || rawVal <= 0) {
      prevEl.classList.add('hidden');
    } else {
      const { baseCents, remainderCents } = valMode === 'total'
        ? splitCents(rawVal, totalInst)
        : { baseCents: Math.round(rawVal * 100), remainderCents: 0 };
      const count = totalInst - currInst + 1;
      const lastCents = baseCents + remainderCents;
      const endMonth = addMonths(firstMonth, count - 1);
      const launchSum = ((count - 1) * baseCents + lastCents) / 100;
      const duePreview = makeDateInMonth(firstMonth, card.dueDay);

      if (totalInst === 1) {
        prevEl.innerHTML = `<strong>À vista (CC):</strong> ${formatBRL(rawVal)} • Entra na fatura <strong>${monthLabel(firstMonth)}</strong> (venc. ${duePreview}).`;
      } else if (remainderCents > 0 && valMode === 'total') {
        prevEl.innerHTML = `
          <div><strong>${totalInst}x (PC)</strong> — lançando ${count} parcela(s) (${currInst}/${totalInst} até ${totalInst}/${totalInst}) • <strong>${monthLabel(firstMonth)}</strong> → <strong>${monthLabel(endMonth)}</strong></div>
          <div>Parcelas normais: <strong>${formatBRL(baseCents / 100)}</strong> • Última (${totalInst}/${totalInst}): <strong>${formatBRL(lastCents / 100)}</strong> <span class="text-[10px]">(ajuste de +${remainderCents} cent.)</span> • Total lançado: <strong>${formatBRL(launchSum)}</strong></div>`;
      } else {
        prevEl.innerHTML = `
          <div><strong>${totalInst}x (PC)</strong> — lançando ${count} parcela(s) de <strong>${formatBRL(baseCents / 100)}</strong> (${currInst}/${totalInst} até ${totalInst}/${totalInst})</div>
          <div>Faturas: <strong>${monthLabel(firstMonth)}</strong> até <strong>${monthLabel(endMonth)}</strong> • Total lançado: <strong>${formatBRL(launchSum)}</strong></div>`;
      }
      prevEl.classList.remove('hidden');
    }
  }
}

function renderDashboardCardsSummary(selectedMonth) {
  const wrap = document.getElementById('dash-cards-summary-wrap');
  const container = document.getElementById('dash-cards-summary');
  if (!wrap || !container) return;
  if (!appState.cards.length) {
    container.innerHTML = `<div class="col-span-full text-xs text-slate-400 py-2">Nenhum cartão cadastrado. Cadastre em <strong>Configurações → Cartões de Crédito</strong>.</div>`;
    return;
  }
  const today = getTodayStr();
  container.innerHTML = appState.cards.map(c => {
    const li = getCardLimitInfo(c);
    const barCls = li.overLimit > 0 || li.pct >= 90 ? 'bg-rose-500' : li.pct >= 70 ? 'bg-amber-500' : 'bg-brand-600';
    const items = getCardInvoiceItems(c.id, selectedMonth);
    const st = getInvoiceStats(items, c, selectedMonth);
    const overdueBuckets = getAllCardInvoiceBuckets().filter(b => b.cardId === c.id && b.stats.remaining > 0 && b.stats.dueDate < today);
    const hasFutureUnpaid = (appState.transactions || []).some(t => isCardPurchase(t) && t.cardId === c.id && !t.paid && (t.date || '').slice(0, 7) > selectedMonth);
    const payMonth = st.remaining > 0 ? selectedMonth : (overdueBuckets.length ? overdueBuckets[0].month : selectedMonth);
    const canPay = st.remaining > 0 || overdueBuckets.length > 0;

    return `
      <div class="p-3.5 rounded-2xl bg-slate-50 border ${overdueBuckets.length ? 'border-rose-300' : 'border-slate-200'} space-y-2.5 text-xs">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="font-display font-bold text-sm text-slate-900 truncate flex items-center gap-1.5">
              <span>${escapeHtml(c.name)}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${st.badgeCls}">${escapeHtml(st.label)}</span>
            </div>
            <div class="text-[11px] text-slate-500">Fech. dia ${c.closeDay} • Venc. dia ${c.dueDay}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-[10px] font-bold text-slate-400 uppercase">Fatura ${monthLabel(selectedMonth)}</div>
            <div class="font-display font-extrabold text-sm ${st.status === 'paid' ? 'text-emerald-700' : 'text-rose-700'}">${formatBRL(st.total)}</div>
          </div>
        </div>

        ${overdueBuckets.length ? `<div class="px-2.5 py-1.5 rounded-xl bg-rose-100 text-rose-800 text-[11px] font-bold flex items-center justify-between gap-2"><span>${overdueBuckets.length} fatura(s) atrasada(s)</span><span>${formatBRL(overdueBuckets.reduce((s, b) => s + b.stats.remainingCents, 0) / 100)}</span></div>` : ''}

        <div class="space-y-1">
          <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div style="width:${li.pct}%" class="h-full ${barCls} transition-all"></div>
          </div>
          <div class="flex flex-wrap justify-between gap-1 text-[11px] font-semibold">
            <span class="text-slate-600">Usado: ${formatBRL(li.used)} (${li.pct}%)</span>
            ${li.overLimit > 0
              ? `<span class="text-rose-700">Excedido: ${formatBRL(li.overLimit)}</span>`
              : `<span class="text-emerald-700">Disp: ${formatBRL(li.available)}</span>`}
          </div>
          <div class="text-[10px] text-slate-500">
            Limite Total: ${formatBRL(li.totalLimit)}${li.guaranteedLimit > 0 ? ` <span class="text-indigo-700 font-semibold">(incl. ${formatBRL(li.guaranteedLimit)} Limite Garantido)</span>` : ''}
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-1.5 pt-1">
          <button type="button" data-cid="${escapeHtml(c.id)}" data-month="${escapeHtml(selectedMonth)}" onclick="openCardInvoicesInStatement(this.dataset.cid, this.dataset.month)" class="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold">
            Extrato
          </button>
          ${canPay ? `
            <button type="button" data-cid="${escapeHtml(c.id)}" data-month="${escapeHtml(payMonth)}" onclick="openPayInvoiceModal(this.dataset.cid, this.dataset.month, 'invoice')" class="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold">
              Pagar / Antecipar
            </button>` : (hasFutureUnpaid ? `
            <button type="button" data-cid="${escapeHtml(c.id)}" data-month="${escapeHtml(selectedMonth)}" onclick="openPayInvoiceModal(this.dataset.cid, this.dataset.month, 'installments')" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold">
              Antecipar Parcelas
            </button>` : '')}
        </div>
      </div>
    `;
  }).join('');
}

// ==================== MODAL PAGAR / ANTECIPAR FATURA & PARCELAS ====================
function openPayInvoiceModal(cardId, invoiceMonth, defaultMode = 'invoice') {
  const card = appState.cards.find(c => c.id === cardId);
  if (!card) { showToast('Cartão não encontrado.', 'error'); return; }
  const openBuckets = getAllCardInvoiceBuckets()
    .filter(b => b.cardId === cardId && b.stats.total > 0)
    .sort((a, b) => (a.month > b.month ? 1 : -1));

  let targetMonth = invoiceMonth || getCurrentMonthStr();
  const unpaidBuckets = openBuckets.filter(b => b.stats.remaining > 0);
  if (!openBuckets.some(b => b.month === targetMonth) && unpaidBuckets.length) {
    targetMonth = unpaidBuckets[0].month;
  }

  payInvoiceCtx = { cardId, month: targetMonth, mode: defaultMode };
  const li = getCardLimitInfo(card);
  document.getElementById('pay-inv-title').textContent = `${card.name}`;
  document.getElementById('pay-inv-subtitle').textContent = `Limite disponível: ${formatBRL(li.available)} de ${formatBRL(li.totalLimit)} • Usado: ${formatBRL(li.used)}`;

  const monthSel = document.getElementById('pay-inv-month');
  if (openBuckets.length) {
    monthSel.innerHTML = openBuckets.map(b => `<option value="${escapeHtml(b.month)}">${monthLabel(b.month)} — ${b.stats.label} (Resta ${formatBRL(b.stats.remaining)})</option>`).join('');
    monthSel.value = openBuckets.some(b => b.month === targetMonth) ? targetMonth : openBuckets[0].month;
  } else {
    monthSel.innerHTML = `<option value="${escapeHtml(targetMonth)}">${monthLabel(targetMonth)} — Sem compras</option>`;
  }

  document.getElementById('pay-inv-date').value = getTodayStr();
  document.getElementById('ant-date').value = getTodayStr();
  document.getElementById('ant-discount').value = '0';

  refreshPayInvoiceSummary();
  renderAnticipateInstallmentsList();
  switchPayInvoiceMode(defaultMode);

  document.getElementById('modal-pay-invoice').classList.remove('hidden');
  lucide.createIcons();
}

function closePayInvoiceModal() {
  document.getElementById('modal-pay-invoice').classList.add('hidden');
}

function switchPayInvoiceMode(mode) {
  payInvoiceCtx.mode = mode;
  const isInv = mode === 'invoice';
  document.getElementById('form-pay-invoice').classList.toggle('hidden', !isInv);
  document.getElementById('form-anticipate-inst').classList.toggle('hidden', isInv);
  document.getElementById('pay-tab-invoice').className = isInv
    ? 'py-2 rounded-lg text-xs font-bold bg-white text-brand-700 shadow-xs'
    : 'py-2 rounded-lg text-xs font-bold text-slate-600';
  document.getElementById('pay-tab-installments').className = !isInv
    ? 'py-2 rounded-lg text-xs font-bold bg-white text-indigo-700 shadow-xs'
    : 'py-2 rounded-lg text-xs font-bold text-slate-600';
  if (!isInv) renderAnticipateInstallmentsList();
}

function refreshPayInvoiceSummary() {
  const card = appState.cards.find(c => c.id === payInvoiceCtx.cardId);
  const month = document.getElementById('pay-inv-month').value || payInvoiceCtx.month;
  payInvoiceCtx.month = month;
  const items = getCardInvoiceItems(payInvoiceCtx.cardId, month);
  const st = getInvoiceStats(items, card, month);

  const statsEl = document.getElementById('pay-inv-stats');
  statsEl.innerHTML = `
    <div class="flex justify-between"><span class="text-slate-600">Total da fatura (${monthLabel(month)}):</span><strong>${formatBRL(st.total)}</strong></div>
    <div class="flex justify-between"><span class="text-slate-600">Já pago / antecipado:</span><strong class="text-emerald-700">${formatBRL(st.paid)}</strong></div>
    <div class="flex justify-between pt-1 border-t border-slate-200"><span class="font-bold text-slate-800">Restante em aberto:</span><strong class="text-rose-700">${formatBRL(st.remaining)}</strong></div>
    <div class="text-[10px] text-slate-500">Vencimento: ${escapeHtml(st.dueDate)} • ${st.countCC} à vista • ${st.countPC} parcelada(s)</div>`;

  const amtEl = document.getElementById('pay-inv-amount');
  amtEl.max = st.remaining > 0 ? st.remaining.toFixed(2) : '';
  amtEl.value = st.remaining > 0 ? st.remaining.toFixed(2) : '';
  const submitBtn = document.getElementById('pay-inv-submit-btn');
  const quickBtns = document.getElementById('pay-inv-quick-btns');
  if (submitBtn) submitBtn.disabled = st.remaining <= 0;
  if (quickBtns) quickBtns.classList.toggle('hidden', st.remaining <= 0);
  amtEl.disabled = st.remaining <= 0;

  const cardName = card ? card.name : 'Cartão';
  document.getElementById('pay-inv-desc').value = `Pagamento fatura ${cardName} (${monthLabel(month)})`;
  updatePayInvoicePreview();
}

function fillPayInvoiceAmount(kind) {
  const card = appState.cards.find(c => c.id === payInvoiceCtx.cardId);
  const st = getInvoiceStats(getCardInvoiceItems(payInvoiceCtx.cardId, payInvoiceCtx.month), card, payInvoiceCtx.month);
  if (st.remainingCents <= 0) return;
  let targetCents = st.remainingCents;
  if (kind === 'half') targetCents = Math.max(1, Math.round(st.remainingCents * 0.5));
  if (kind === 'min') targetCents = Math.max(1, Math.round(st.remainingCents * 0.15));
  document.getElementById('pay-inv-amount').value = (targetCents / 100).toFixed(2);
  const cardName = card ? card.name : 'Cartão';
  document.getElementById('pay-inv-desc').value = targetCents < st.remainingCents
    ? `Antecipação parcial fatura ${cardName} (${monthLabel(payInvoiceCtx.month)})`
    : `Pagamento fatura ${cardName} (${monthLabel(payInvoiceCtx.month)})`;
  updatePayInvoicePreview();
}

function updatePayInvoicePreview() {
  const card = appState.cards.find(c => c.id === payInvoiceCtx.cardId);
  const prevEl = document.getElementById('pay-inv-preview');
  if (!prevEl || !card) return;
  const st = getInvoiceStats(getCardInvoiceItems(payInvoiceCtx.cardId, payInvoiceCtx.month), card, payInvoiceCtx.month);
  const payVal = parseFloat(document.getElementById('pay-inv-amount').value || '0') || 0;
  const li = getCardLimitInfo(card);
  if (st.remainingCents <= 0) {
    prevEl.innerHTML = 'Esta fatura já está totalmente quitada.';
    return;
  }
  if (payVal <= 0) {
    prevEl.innerHTML = 'Informe um valor maior que R$ 0,00 para simular a liberação de limite.';
    return;
  }
  const clampedPay = Math.min(payVal, st.remaining);
  const newAvail = Math.max(0, li.totalLimit - Math.max(0, li.used - clampedPay));
  const isPartial = Math.round(clampedPay * 100) < st.remainingCents;
  prevEl.innerHTML = `
    <strong>${isPartial ? 'Antecipação / Pagamento parcial:' : 'Quitação total:'}</strong>
    debita <strong>${formatBRL(clampedPay)}</strong> da conta/carteira (código <strong>F7</strong>, sem duplicar despesa),
    libera <strong>${formatBRL(clampedPay)}</strong> de limite (novo disponível: <strong>${formatBRL(newAvail)}</strong>).`;
}

function settleInvoiceItems(cardId, invoiceMonth, payAmountReais, payDate, payMethod, desc, targetTxIds = null, discountReais = 0) {
  const candidates = appState.transactions
    .filter(t => isCardPurchase(t) && t.cardId === cardId && !t.paid && (
      targetTxIds ? targetTxIds.includes(t.id) : (t.date || '').slice(0, 7) === invoiceMonth
    ))
    .sort((a, b) => {
      if (a.date !== b.date) return a.date > b.date ? 1 : -1;
      return (a.purchaseDate || '') > (b.purchaseDate || '') ? 1 : -1;
    });

  const discountCents = Math.max(0, Math.round(Number(discountReais || 0) * 100));
  const payCents = Math.max(0, Math.round(Number(payAmountReais || 0) * 100));
  let nominalBudgetCents = targetTxIds
    ? candidates.reduce((s, t) => s + getTxRemainingCents(t), 0)
    : payCents;

  const allocations = [];
  const f7Id = `tx_f7_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

  for (const t of candidates) {
    if (nominalBudgetCents <= 0) break;
    const txRem = getTxRemainingCents(t);
    if (txRem <= 0) continue;
    const apply = targetTxIds ? txRem : Math.min(txRem, nominalBudgetCents);
    const newPaidCents = getTxPaidCents(t) + apply;
    const fullCents = getTxTotalCents(t);
    t.paidAmount = Number((newPaidCents / 100).toFixed(2));
    if (newPaidCents >= fullCents) {
      t.paid = true;
      t.paidAt = payDate;
      t.paidTxId = f7Id;
    }
    allocations.push({ txId: t.id, amount: Number((apply / 100).toFixed(2)) });
    nominalBudgetCents -= apply;
  }

  const nominalTotalCents = allocations.reduce((s, a) => s + Math.round(a.amount * 100), 0);
  const actualDebitCents = Math.max(0, targetTxIds ? (nominalTotalCents - discountCents) : nominalTotalCents);

  appState.transactions.unshift({
    id: f7Id,
    date: payDate,
    dueDay: Number(payDate.split('-')[2] || 1),
    userId: currentUser.id,
    userName: currentUser.name,
    type: 'expense',
    code: 'F7',
    group: 'Serviços Financeiros',
    subgroup: 'Pagamento fatura cartão',
    payment: payMethod,
    cardId,
    invoiceMonth,
    amount: Number((actualDebitCents / 100).toFixed(2)),
    nominalAmount: Number((nominalTotalCents / 100).toFixed(2)),
    discount: Number((discountCents / 100).toFixed(2)),
    description: desc,
    status: 'confirmed',
    isCardPayment: true,
    settledAllocations: allocations
  });
  saveState(true);
  return { f7Id, actualDebit: actualDebitCents / 100, nominalFreed: nominalTotalCents / 100, count: allocations.length };
}

function submitPayInvoice(e) {
  e.preventDefault();
  const card = appState.cards.find(c => c.id === payInvoiceCtx.cardId);
  if (!card) return;
  const month = payInvoiceCtx.month;
  const st = getInvoiceStats(getCardInvoiceItems(card.id, month), card, month);
  const payVal = parseFloat(document.getElementById('pay-inv-amount').value || '0') || 0;
  if (st.remainingCents <= 0) { showToast('Esta fatura já está paga.', 'info'); return; }
  if (payVal <= 0) { showToast('Informe um valor válido.', 'error'); return; }
  if (Math.round(payVal * 100) > st.remainingCents) {
    showToast(`Valor máximo para esta fatura: ${formatBRL(st.remaining)}. Para pagar meses futuros, use a aba "Antecipar Parcelas".`, 'error');
    return;
  }
  const payDate = document.getElementById('pay-inv-date').value || getTodayStr();
  const payMethod = document.getElementById('pay-inv-method').value || 'TR';
  const desc = document.getElementById('pay-inv-desc').value.trim() || `Pagamento fatura ${card.name} (${monthLabel(month)})`;

  const res = settleInvoiceItems(card.id, month, payVal, payDate, payMethod, desc, null, 0);
  closePayInvoiceModal();
  if (activeTab === 'dashboard') renderDashboard();
  if (activeTab === 'statement') renderStatement();
  if (activeTab === 'config') renderConfigAll();
  updateNotifBadge();
  showToast(`F7 registrado (${formatBRL(res.actualDebit)})! Limite liberado e ${res.count} item(ns) atualizado(s).`);
}

function renderAnticipateInstallmentsList() {
  const card = appState.cards.find(c => c.id === payInvoiceCtx.cardId);
  const listEl = document.getElementById('ant-items-list');
  if (!listEl || !card) return;
  const baseMonth = payInvoiceCtx.month || getCurrentMonthStr();
  const futureItems = (appState.transactions || [])
    .filter(t => isCardPurchase(t) && t.cardId === card.id && !t.paid && (t.date || '').slice(0, 7) >= baseMonth)
    .sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));

  if (!futureItems.length) {
    listEl.innerHTML = '<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-400">Não há compras ou parcelas em aberto para antecipar neste cartão.</div>';
    document.getElementById('ant-submit-btn').disabled = true;
  } else {
    document.getElementById('ant-submit-btn').disabled = false;
    listEl.innerHTML = futureItems.map(t => {
      const rem = getTxRemainingCents(t) / 100;
      const m = (t.date || '').slice(0, 7);
      const tag = t.installmentTotal > 1 ? `Parc. ${t.installmentCurrent}/${t.installmentTotal}` : 'À vista';
      return `
        <label class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-200 cursor-pointer text-xs">
          <div class="flex items-center gap-2 min-w-0">
            <input type="checkbox" class="ant-tx-chk accent-indigo-600 rounded" data-txid="${escapeHtml(t.id)}" data-rem="${rem.toFixed(2)}" onchange="updateAnticipatePreview()" />
            <div class="min-w-0">
              <div class="font-bold text-slate-900 truncate">${escapeHtml(t.description)} <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 ml-1">${tag}</span></div>
              <div class="text-[10px] text-slate-500">Fatura ${monthLabel(m)} • Venc. ${escapeHtml(t.date)}</div>
            </div>
          </div>
          <strong class="text-rose-700 shrink-0">${formatBRL(rem)}</strong>
        </label>`;
    }).join('');
  }
  document.getElementById('ant-desc').value = `Antecipação de parcelas — ${card.name}`;
  updateAnticipatePreview();
}

function toggleAllAnticipateItems(checked) {
  document.querySelectorAll('.ant-tx-chk').forEach(ch => { ch.checked = !!checked; });
  updateAnticipatePreview();
}

function updateAnticipatePreview() {
  const card = appState.cards.find(c => c.id === payInvoiceCtx.cardId);
  const prevEl = document.getElementById('ant-preview');
  if (!prevEl || !card) return;
  const checked = Array.from(document.querySelectorAll('.ant-tx-chk:checked'));
  const nominalCents = checked.reduce((s, ch) => s + Math.round(parseFloat(ch.dataset.rem || '0') * 100), 0);
  const discountCents = Math.max(0, Math.round((parseFloat(document.getElementById('ant-discount').value || '0') || 0) * 100));
  const finalDebitCents = Math.max(0, nominalCents - discountCents);
  const li = getCardLimitInfo(card);
  const newAvail = Math.max(0, li.totalLimit - Math.max(0, li.used - (nominalCents / 100)));
  const btn = document.getElementById('ant-submit-btn');
  if (btn) btn.disabled = checked.length === 0;

  if (!checked.length) {
    prevEl.innerHTML = 'Marque uma ou mais parcelas acima para calcular a antecipação e o limite liberado.';
    return;
  }
  prevEl.innerHTML = `
    <div><strong>${checked.length} item(ns) selecionado(s)</strong> • Soma nominal: <strong>${formatBRL(nominalCents / 100)}</strong>${discountCents > 0 ? ` • Desconto: <strong class="text-emerald-700">-${formatBRL(discountCents / 100)}</strong>` : ''}</div>
    <div>Debitado da conta (F7): <strong>${formatBRL(finalDebitCents / 100)}</strong> • Limite liberado (integral): <strong>${formatBRL(nominalCents / 100)}</strong> (novo disp.: <strong>${formatBRL(newAvail)}</strong>)</div>`;
}

function submitAnticipateInstallments(e) {
  e.preventDefault();
  const card = appState.cards.find(c => c.id === payInvoiceCtx.cardId);
  if (!card) return;
  const checked = Array.from(document.querySelectorAll('.ant-tx-chk:checked'));
  if (!checked.length) { showToast('Selecione ao menos uma parcela.', 'error'); return; }
  const ids = checked.map(ch => ch.dataset.txid);
  const nominalCents = checked.reduce((s, ch) => s + Math.round(parseFloat(ch.dataset.rem || '0') * 100), 0);
  const discountVal = Math.max(0, parseFloat(document.getElementById('ant-discount').value || '0') || 0);
  if (Math.round(discountVal * 100) >= nominalCents) {
    showToast('O desconto deve ser menor que o valor nominal selecionado.', 'error');
    return;
  }
  const payDate = document.getElementById('ant-date').value || getTodayStr();
  const payMethod = document.getElementById('ant-method').value || 'TR';
  const desc = document.getElementById('ant-desc').value.trim() || `Antecipação de parcelas — ${card.name}`;
  const payDebit = (nominalCents - Math.round(discountVal * 100)) / 100;

  const res = settleInvoiceItems(card.id, payDate.slice(0, 7), payDebit, payDate, payMethod, desc, ids, discountVal);
  closePayInvoiceModal();
  if (activeTab === 'dashboard') renderDashboard();
  if (activeTab === 'statement') renderStatement();
  if (activeTab === 'config') renderConfigAll();
  updateNotifBadge();
  showToast(`Antecipação concluída! Pago ${formatBRL(res.actualDebit)}, liberado ${formatBRL(res.nominalFreed)} de limite.`);
}

function setInvestOp(op) {
  investOp = op;
  document.getElementById('btn-inv-deposit').className = op === 'deposit'
    ? 'py-2 rounded-lg text-xs font-bold bg-indigo-600 text-white' : 'py-2 rounded-lg text-xs font-bold text-slate-600';
  document.getElementById('btn-inv-withdraw').className = op === 'withdraw'
    ? 'py-2 rounded-lg text-xs font-bold bg-amber-600 text-white' : 'py-2 rounded-lg text-xs font-bold text-slate-600';
}

function handleInvestSubmit(e) {
  e.preventDefault();
  const amount = parseFloat(document.getElementById('inv-amount').value);
  const date = document.getElementById('inv-date').value || getTodayStr();
  const kind = document.getElementById('inv-kind').value;
  const source = document.getElementById('inv-source').value;
  const guaranteedCardId = document.getElementById('inv-guaranteed-card')?.value || '';
  const desc = document.getElementById('inv-desc').value.trim() || `${investOp === 'deposit' ? 'Aporte' : 'Resgate'} — ${kind}`;
  const txObj = {
    id: `tx_inv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    date, dueDay: Number(date.split('-')[2] || 1),
    userId: currentUser.id, userName: currentUser.name,
    type: investOp === 'deposit' ? 'invest_deposit' : 'invest_withdraw',
    code: investOp === 'deposit' ? 'INV+' : 'INV-',
    group: 'Investimentos', subgroup: kind,
    payment: source, amount, description: desc, status: 'confirmed'
  };
  if (guaranteedCardId) txObj.guaranteedCardId = guaranteedCardId;
  appState.transactions.unshift(txObj);
  saveState(true);
  document.getElementById('form-invest').reset();
  document.getElementById('inv-date').value = getTodayStr();
  populateGuaranteedCardDropdown('inv-guaranteed-card');
  const wasDeposit = investOp === 'deposit';
  setInvestOp('deposit');
  showToast(guaranteedCardId
    ? (wasDeposit ? 'Aporte registrado e Limite Garantido aumentado!' : 'Resgate registrado e Limite Garantido reduzido!')
    : (wasDeposit ? 'Aporte registrado!' : 'Resgate registrado!'));
  switchTab('dashboard');
}

function getStoredKeySet(storageKey) {
  try {
    const arr = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch { return new Set(); }
}
function saveStoredKeySet(storageKey, set) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(Array.from(set).slice(-300)));
  } catch {}
}
function sendBrowserNotification(title, body, uniqueKey) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const sentSet = getStoredKeySet(SENT_NOTIFS_KEY);
  if (uniqueKey && sentSet.has(uniqueKey)) return;
  try {
    new Notification(title, { body });
    if (uniqueKey) {
      sentSet.add(uniqueKey);
      saveStoredKeySet(SENT_NOTIFS_KEY, sentSet);
    }
  } catch {}
}

function getDueNotifications() {
  const today = getTodayStr();
  const soonLimit = addDaysToDateStr(today, 5);
  // Lançamentos pendentes individuais (exceto compras de cartão, que são agrupadas em fatura)
  const pending = appState.transactions
    .filter(t => t.status === 'pending' && !isCardPurchase(t) && t.date <= today)
    .map(t => ({ kind: 'pending', key: `pend:${t.id}`, tx: t }));
  const autoToday = appState.transactions
    .filter(t => t.isRecurring && t.postMode === 'auto' && !isCardPurchase(t) && t.status !== 'pending' && t.date === today)
    .map(t => ({ kind: 'auto', key: `auto:${t.id}`, tx: t }));
  // 1 alerta consolidado por fatura de cartão vencida ou a vencer em até 5 dias
  const invoices = getAllCardInvoiceBuckets()
    .filter(b => b.card && b.stats.remaining > 0 && b.stats.dueDate <= soonLimit)
    .map(b => ({
      kind: 'invoice',
      key: `inv:${b.cardId}:${b.month}`,
      bucket: b,
      overdue: b.stats.dueDate < today,
      daysLeft: daysDiffFromToday(b.stats.dueDate)
    }))
    .sort((a, b) => (a.bucket.stats.dueDate > b.bucket.stats.dueDate ? 1 : -1));
  return [...invoices, ...pending, ...autoToday];
}

function checkAndSendDueNotifications() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const readSet = getStoredKeySet(READ_NOTIFS_KEY);
  getDueNotifications().forEach(n => {
    if (readSet.has(n.key)) return;
    if (n.kind === 'invoice') {
      const b = n.bucket;
      const prefix = n.overdue ? 'Fatura atrasada' : (n.daysLeft === 0 ? 'Fatura vence hoje' : `Fatura vence em ${n.daysLeft}d`);
      sendBrowserNotification(`${prefix} — ${b.card.name}`, `${monthLabel(b.month)}: ${formatBRL(b.stats.remaining)} em aberto`, n.key);
      return;
    }
    const title = n.kind === 'pending' ? `Confirmação pendente (${n.tx.date})` : `Lançamento automático hoje`;
    sendBrowserNotification(title, `${n.tx.description} — ${formatBRL(n.tx.amount)}`, n.key);
  });
}

function updateNotifBadge() {
  const readSet = getStoredKeySet(READ_NOTIFS_KEY);
  const unreadCount = getDueNotifications().filter(n => !readSet.has(n.key) || (n.kind === 'invoice' && n.overdue)).length;
  const b = document.getElementById('notif-badge');
  if (!b) return;
  if (unreadCount > 0) {
    b.textContent = String(unreadCount);
    b.classList.remove('hidden');
  } else {
    b.classList.add('hidden');
  }
}

function renderPendingBanner() {
  const due = getDueNotifications().filter(n => n.kind === 'pending' || n.kind === 'invoice');
  const banner = document.getElementById('dash-pending-banner');
  if (!banner) return;
  if (!due.length) {
    banner.classList.add('hidden');
    banner.innerHTML = '';
    updateNotifBadge();
    return;
  }
  banner.classList.remove('hidden');
  const moreHtml = due.length > 3
    ? `<div class="text-right"><button onclick="openNotificationsModal()" class="text-[11px] font-bold text-amber-900 underline">Ver todos os ${due.length} alertas</button></div>`
    : '';
  banner.innerHTML = due.slice(0, 3).map(n => {
    if (n.kind === 'invoice') {
      const b = n.bucket;
      const cls = n.overdue ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-amber-50 border-amber-200 text-amber-900';
      const lbl = n.overdue ? 'Fatura atrasada' : (n.daysLeft === 0 ? 'Fatura vence hoje' : `Fatura vence em ${n.daysLeft} dia(s)`);
      return `
        <div class="p-3 rounded-2xl border ${cls} flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <strong>${lbl} (${escapeHtml(b.stats.dueDate)}):</strong>
            <span class="ml-1">${escapeHtml(b.card.name)} ${monthLabel(b.month)} — <strong>${formatBRL(b.stats.remaining)}</strong></span>
          </div>
          <button type="button" data-cid="${escapeHtml(b.cardId)}" data-month="${escapeHtml(b.month)}" onclick="openPayInvoiceModal(this.dataset.cid, this.dataset.month, 'invoice')" class="px-3 py-1 rounded-lg bg-brand-600 text-white font-bold">Pagar / Antecipar</button>
        </div>`;
    }
    const t = n.tx;
    return `
      <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <strong class="text-amber-900">Lembrete de vencimento (${escapeHtml(t.date)}):</strong>
          <span class="text-amber-800 ml-1">${escapeHtml(t.description)} — <strong>${formatBRL(t.amount)}</strong></span>
        </div>
        <div class="flex items-center gap-2">
          <button data-txid="${escapeHtml(t.id)}" onclick="confirmPendingTx(this.dataset.txid)" class="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold">Confirmar</button>
        </div>
      </div>`;
  }).join('') + moreHtml;
  updateNotifBadge();
}

function confirmPendingTx(id) {
  const tx = appState.transactions.find(t => t.id === id);
  if (!tx) return;
  tx.status = 'confirmed';
  saveState(true);
  renderDashboard();
  if (activeTab === 'statement') renderStatement();
  if (activeTab === 'simulator') renderSimulator();
  updateNotifBadge();
  showToast('Lançamento confirmado no saldo!');
}

function dismissAutoNotif(key) {
  const readSet = getStoredKeySet(READ_NOTIFS_KEY);
  readSet.add(key);
  saveStoredKeySet(READ_NOTIFS_KEY, readSet);
  updateNotifBadge();
  openNotificationsModal();
}

function openNotificationsModal() {
  const due = getDueNotifications();
  const readSet = getStoredKeySet(READ_NOTIFS_KEY);
  const list = document.getElementById('notifications-list');
  if (list) {
    list.innerHTML = due.length
      ? due.map(n => {
          const isRead = readSet.has(n.key);
          if (n.kind === 'invoice') {
            const b = n.bucket;
            const lbl = n.overdue ? 'Atrasada' : (n.daysLeft === 0 ? 'Vence hoje' : `Vence em ${n.daysLeft}d`);
            return `
              <div class="p-3 rounded-xl ${n.overdue ? 'bg-rose-50 border border-rose-200' : 'bg-amber-50 border border-amber-200'} flex items-center justify-between gap-2">
                <div>
                  <div class="font-bold text-slate-900">Fatura ${escapeHtml(b.card.name)} (${monthLabel(b.month)}) <span class="text-[9px] font-bold px-1.5 py-0.5 rounded ${n.overdue ? 'bg-rose-200 text-rose-900' : 'bg-amber-200 text-amber-900'} ml-1">${lbl}</span></div>
                  <div class="text-slate-600">Venc: ${escapeHtml(b.stats.dueDate)} • Em aberto: <strong>${formatBRL(b.stats.remaining)}</strong></div>
                </div>
                <button type="button" data-cid="${escapeHtml(b.cardId)}" data-month="${escapeHtml(b.month)}" onclick="closeNotificationsModal(); openPayInvoiceModal(this.dataset.cid, this.dataset.month, 'invoice');" class="px-2.5 py-1 rounded-lg bg-brand-600 text-white font-bold shrink-0">Pagar</button>
              </div>`;
          }
          const t = n.tx;
          if (n.kind === 'pending') {
            return `
              <div class="p-3 rounded-xl ${isRead ? 'bg-slate-50 border border-slate-200' : 'bg-amber-50 border border-amber-200'} flex items-center justify-between gap-2">
                <div>
                  <div class="font-bold text-slate-900">${escapeHtml(t.description)}</div>
                  <div class="text-slate-600">${escapeHtml(t.group)} • ${escapeHtml(t.date)} • <strong>${formatBRL(t.amount)}</strong></div>
                </div>
                <button data-txid="${escapeHtml(t.id)}" onclick="confirmPendingTx(this.dataset.txid); openNotificationsModal();" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold shrink-0">Confirmar</button>
              </div>`;
          }
          return `
            <div class="p-3 rounded-xl ${isRead ? 'bg-slate-50 border border-slate-200 opacity-75' : 'bg-sky-50 border border-sky-200'} flex items-center justify-between gap-2">
              <div>
                <div class="font-bold text-slate-900">${escapeHtml(t.description)} <span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 ml-1">Auto</span></div>
                <div class="text-slate-600">Efetivado hoje • ${escapeHtml(t.group)} • <strong>${formatBRL(t.amount)}</strong></div>
              </div>
              ${isRead ? '' : `<button data-nkey="${escapeHtml(n.key)}" onclick="dismissAutoNotif(this.dataset.nkey)" class="px-2.5 py-1 rounded-lg bg-sky-600 text-white font-bold shrink-0">OK</button>`}
            </div>`;
        }).join('')
      : '<div class="text-center text-slate-400 py-6">Nenhum lembrete pendente para hoje.</div>';
  }
  document.getElementById('modal-notifications').classList.remove('hidden');
  lucide.createIcons();
}
function closeNotificationsModal() { document.getElementById('modal-notifications').classList.add('hidden'); }
function markAllNotifsRead() {
  const readSet = getStoredKeySet(READ_NOTIFS_KEY);
  getDueNotifications().forEach(n => readSet.add(n.key));
  saveStoredKeySet(READ_NOTIFS_KEY, readSet);
  updateNotifBadge();
  closeNotificationsModal();
  showToast('Notificações marcadas como lidas.', 'info');
}

function requestNotifPermission() {
  if (!('Notification' in window)) return showToast('Navegador não suporta notificações.', 'error');
  Notification.requestPermission().then(p => {
    showToast(p === 'granted' ? 'Alertas ativados!' : 'Permissão negada.', p === 'granted' ? 'success' : 'error');
    if (p === 'granted') checkAndSendDueNotifications();
  });
}

let syncVisibilityBound = false;
function startAutoSync() {
  if (syncTimerId) clearInterval(syncTimerId);
  syncTimerId = setInterval(() => {
    if (appState.scriptUrl && currentUser && !document.hidden) pullFromCloud(true);
  }, 30000);
  if (!syncVisibilityBound) {
    syncVisibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && appState.scriptUrl && currentUser) pullFromCloud(true);
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (typeof captureQuickActionOnBoot === 'function') captureQuickActionOnBoot();
  if (typeof registerPwaServiceWorker === 'function') registerPwaServiceWorker();
  checkMagicLinkOnBoot();
});
