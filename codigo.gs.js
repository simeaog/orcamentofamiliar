/**
 * BACKEND GOOGLE APPS SCRIPT — ORÇAMENTO FAMILIAR IDEC
 * Sincronização em nuvem para Dani & Simeão (Android / iOS / Web)
 */

const SHEET_DATA = 'Dados';
const SHEET_LOG = 'Log_Lancamentos';

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'load';
    
    if (action === 'ping') {
      return jsonResponse({ ok: true, message: 'Conectado ao Google Sheets!' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = getOrCreateSheet(ss, SHEET_DATA);
    const raw = sheet.getRange('A1').getValue();

    if (!raw) {
      return jsonResponse({ ok: true, data: null, updatedAt: null });
    }

    const updatedAt = sheet.getRange('B1').getValue();
    return jsonResponse({
      ok: true,
      data: JSON.parse(raw),
      updatedAt: updatedAt ? new Date(updatedAt).toISOString() : null
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // 1. Salva o estado completo em JSON na aba "Dados" (usado pelo app para sincronizar)
    const sheet = getOrCreateSheet(ss, SHEET_DATA);
    const jsonString = JSON.stringify(body.data || body);
    const now = new Date();
    
    sheet.getRange('A1').setValue(jsonString);
    sheet.getRange('B1').setValue(now);
    sheet.getRange('C1').setValue(body.user || 'Sistema');

    // 2. Opcional: espelha os lançamentos em uma tabela legível na aba "Log_Lancamentos"
    if (body.data && Array.isArray(body.data.transactions)) {
      syncReadableLog(ss, body.data.transactions);
    }

    return jsonResponse({
      ok: true,
      message: 'Dados salvos com sucesso!',
      updatedAt: now.toISOString()
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() });
  }
}

function syncReadableLog(ss, transactions) {
  const logSheet = getOrCreateSheet(ss, SHEET_LOG);
  logSheet.clearContents();
  
  const headers = [
    'ID', 'Data', 'Usuário', 'Tipo', 'Código', 'Grupo', 'Subcategoria', 
    'Meio Pagamento', 'Valor (R$)', 'Parcelas', 'Descrição'
  ];
  logSheet.appendRow(headers);
  
  if (transactions.length === 0) return;

  const rows = transactions.map(t => [
    t.id || '',
    t.date || '',
    t.user || '',
    t.type === 'income' ? 'Receita' : 'Despesa',
    t.code || '',
    t.group || '',
    t.subgroup || '',
    t.payment || '',
    Number(t.amount || 0),
    t.installments || 1,
    t.description || ''
  ]);

  logSheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  logSheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  logSheet.getRange(2, 9, rows.length, 1).setNumberFormat('R$ #,##0.00');
}

function getOrCreateSheet(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}