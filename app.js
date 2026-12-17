import { load, save, uid, fresh, validateBackup } from './store.js';
import { invalidate } from './data.js';
import {
  CATEGORIES, catById, METHODS, parseMoney, money, round2, ymOf, addMonths, todayStr, monthName, dayMonth, daysBetween,
  invoice, invoiceKey, invoiceDates, currentKey, cardUsage, incomesIn, expensesIn, monthSummary, upcoming, alerts, splitInstallments,
  installmentPlans, capFirst, monthYearShort, dateIn, financialProfile, PROFILE_LEVELS, levelOf, monthShort,
  payKey, isPaidDirect, installmentsOf, masterPlan, savingTips, savingCapacity, goalPlan, MASTER_RATE,
} from './data.js';
import { donut, bars } from './charts.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;

let state = load();
function applyTheme() {
  const t = state.settings.theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#eef6fb' : '#02050b');
  try { localStorage.setItem('meubolso.theme', t); } catch {}
  // ícone acompanha o tema (aba do navegador e "Adicionar à Tela de Início" do iPhone)
  const swap = (sel, re, light, dark) => { const l = document.querySelector(sel); if (l) l.href = l.getAttribute('href').replace(re, t === 'light' ? light : dark); };
  swap('link[rel="icon"]', /icon(-light)?\.svg$/, 'icon-light.svg', 'icon.svg');
  swap('link[rel="apple-touch-icon"]', /icon(-light)?-180\.png$/, 'icon-light-180.png', 'icon-180.png');
}
const iconBase = () => (document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') || '').replace(/icon(-light)?-180\.png$/, '');
applyTheme();
let view = 'inicio';
let today = todayStr();
let ym = ymOf(today);
let filter = 'todos';
const persist = () => { invalidate(state); if (!save(state)) toast('Não foi possível salvar. O armazenamento do aparelho está cheio?'); };

const CARD_COLORS = ['#a78bfa', '#f97316', '#38bdf8', '#f43f5e', '#facc15', '#34d399', '#e879f9', '#94a3b8'];
const DOW = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dayLabel = (date) => {
  const d = daysBetween(today, date);
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  if (d === -1) return 'ontem';
  const [y, m, dd] = date.split('-').map(Number);
  return `${capFirst(DOW[new Date(y, m - 1, dd).getDay()])}, ${dd}/${String(m).padStart(2, '0')}`;
};
const dayLabelCap = (date) => capFirst(dayLabel(date));

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- navegação ----------
function animateView(cls) {
  const v = $('#view');
  v.classList.remove('enter', 'enter-l', 'enter-r');
  void v.offsetWidth; // reinicia a animação
  v.classList.add(cls);
}
function go(v) {
  const changed = v !== view;
  view = v;
  filter = 'todos';
  render();
  window.scrollTo(0, 0);
  if (changed) animateView('enter');
}
// lente de vidro que desliza até a aba aberta
function moveLens() {
  const bar = $('.tabbar');
  if (!bar) return;
  let lens = bar.querySelector('.tab-lens');
  if (!lens) { lens = document.createElement('span'); lens.className = 'tab-lens'; bar.prepend(lens); }
  const on = bar.querySelector('button.on');
  if (!on) { lens.style.opacity = '0'; return; }
  const b = bar.getBoundingClientRect(), r = on.getBoundingClientRect();
  const x = r.left - b.left - bar.clientLeft, w = r.width;
  const moved = lens.dataset.x && Math.abs(+lens.dataset.x - x) > 1;
  if (!lens.dataset.x) lens.style.transition = 'none';
  lens.style.opacity = '1';
  lens.style.width = `${w}px`;
  lens.style.transform = `translateX(${x}px)`;
  if (!lens.dataset.x) { void lens.offsetWidth; lens.style.transition = ''; }
  lens.dataset.x = x;
  if (moved) { lens.classList.remove('moving'); void lens.offsetWidth; lens.classList.add('moving'); }
}
window.addEventListener('resize', () => { const l = $('.tab-lens'); if (l) delete l.dataset.x; moveLens(); });
function render() {
  today = todayStr();
  applyTheme();
  $$('.tabbar [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  const html = { inicio: viewHome, gastos: viewExpenses, cartoes: viewCards, rendas: viewIncomes, fixas: viewFixed, perfil: viewProfile, ajustes: viewSettings }[view]();
  $('#view').innerHTML = html;
  requestAnimationFrame(moveLens);
}

function monthNav() {
  return `<div class="month">
    <button class="icon-btn" data-act="month" data-d="-1" aria-label="Mês anterior">${icon('left')}</button>
    <span>${capFirst(monthName(ym))}</span>
    <button class="icon-btn" data-act="month" data-d="1" aria-label="Próximo mês">${icon('right')}</button></div>`;
}

// ---------- Início ----------
function viewHome() {
  const al = alerts(state, today);
  const top = `<div class="top">${monthNav()}<div class="top-actions">
    <button class="icon-btn" data-act="alerts" aria-label="Avisos">${icon('bell')}${al.length ? `<span class="dot">${al.length}</span>` : ''}</button>
    ${profileButton()}</div></div>`;

  if (!state.incomes.length && !state.cards.length && !state.expenses.length) {
    return top + `<div class="card empty"><div class="emoji">👋</div><h1>Bem-vindo ao Meu Bolso</h1>
      <p>Comece cadastrando quanto você ganha e seus cartões. Depois é só lançar os gastos pelo botão +.</p>
      <button class="btn primary" data-act="new-income">Adicionar renda</button>
      <button class="btn" data-act="new-card">Adicionar cartão</button>
      <button class="btn" data-act="new-expense">Lançar gasto</button></div>`;
  }

  const s = monthSummary(state, ym, today);
  const isNow = ym === ymOf(today);
  let html = top;
  html += `<div class="card hero">
    <span class="muted small">${s.balance >= 0 ? (isNow ? 'Sobra prevista do mês' : 'Sobra do mês') : 'Falta no mês'}</span>
    <div class="big ${s.balance >= 0 ? 'good' : 'bad'}">${money(s.balance)}</div>
    <div class="grid2">
      <div class="stat"><span class="lab">${icon('in')} Entradas</span><b>${money(s.income)}</b></div>
      <div class="stat"><span class="lab">${icon('out')} Saídas</span><b>${money(s.out)}</b></div>
    </div>
    ${s.pending > 0 ? `<button class="pending-line" data-view="${s.pending === s.pendingFixed ? 'fixas' : 'gastos'}"><span>${icon('repeat')} ${s.pending === s.pendingFixed ? 'Fixas a pagar' : 'A pagar no mês'}</span><b>${money(s.pending)}</b></button>` : ''}
    <div class="methods">
      ${s.byMethod.pix ? `<span>Pix <b>${money(s.byMethod.pix)}</b></span>` : ''}
      ${s.byMethod.debito ? `<span>Débito <b>${money(s.byMethod.debito)}</b></span>` : ''}
      ${s.byMethod.boleto ? `<span>Boleto <b>${money(s.byMethod.boleto)}</b></span>` : ''}
      ${s.byMethod.dinheiro ? `<span>Dinheiro <b>${money(s.byMethod.dinheiro)}</b></span>` : ''}
      ${s.byMethod.cartao ? `<span>Faturas <b>${money(s.byMethod.cartao)}</b></span>` : ''}
    </div></div>`;

  if (isNow && al.length) {
    html += `<h2>Avisos</h2>` + al.slice(0, 3).map(alertHtml).join('');
    if (al.length > 3) html += `<button class="btn small block" data-act="alerts">Ver todos os ${al.length} avisos</button>`;
  }

  // categorias
  const cats = Object.entries(s.byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (cats.length) {
    const segs = cats.map(([id, v]) => ({ value: v, color: catById(id).color, label: catById(id).name }));
    const total = cats.reduce((t, [, v]) => t + v, 0);
    html += `<h2>Para onde foi o dinheiro</h2><div class="card donut-wrap">
      ${donut(segs, { center: money(total).replace(/,\d\d$/, ''), sub: 'no mês' })}
      <div class="legend">${cats.slice(0, 6).map(([id, v]) => `<div><i style="background:${catById(id).color}"></i><span>${catById(id).icon} ${catById(id).name}</span><b>${Math.round((v / total) * 100)}%</b></div>`).join('')}</div></div>`;
  }

  // últimos meses
  const months = [];
  for (let k = -5; k <= 0; k++) {
    const m = addMonths(ym, k);
    const sm = monthSummary(state, m, today);
    months.push({ ym: m, income: sm.income, out: sm.planned, current: k === 0 });
  }
  html += `<h2>Últimos 6 meses</h2><div class="card">${bars(months)}
    <div class="keys"><span><i style="background:var(--good)"></i>Entradas</span><span><i style="background:var(--out)"></i>Saídas</span><span><i style="background:var(--bad)"></i>Saiu mais do que entrou</span></div></div>`;

  // cartões
  if (state.cards.length) {
    html += `<h2>Cartões <button class="link" data-view="cartoes">ver tudo</button></h2><div class="card">` +
      state.cards.map((c) => {
        const u = cardUsage(state, c, today);
        return `<div style="--c:${c.color};margin:4px 0 12px"><div class="row"><b>${esc(c.name)}</b><span class="muted">livre <b class="${u.available < 0 ? 'bad' : ''}" style="color:${u.available < 0 ? '' : 'var(--text)'}">${money(u.available)}</b></span></div>
          <div class="meter ${u.pct >= 0.8 ? 'hot' : ''}"><i style="width:${Math.min(100, u.pct * 100)}%"></i></div></div>`;
      }).join('') + `</div>`;
  }

  // parcelas em andamento
  const plans = installmentPlans(state, today).filter((p) => !p.finished);
  if (plans.length) {
    const owed = round2(plans.reduce((s2, p) => s2 + p.remaining, 0));
    const lastEnd = plans.reduce((m2, p) => (p.endYm > m2 ? p.endYm : m2), '');
    html += `<h2>Parcelas em andamento <button class="link" data-act="plans">ver todas</button></h2>
      <div class="card"><div class="row" style="margin-bottom:6px"><span class="muted">Falta pagar</span><b style="font-size:18px">${money(owed)}</b></div>
      <p class="muted small" style="margin-bottom:6px">${plans.length} ${plans.length === 1 ? 'parcelamento' : 'parcelamentos'} · tudo quitado em ${monthYearShort(lastEnd)}</p>
      ${plans.slice(0, 4).map(planHtml).join('')}</div>`;
  }

  // próximos
  const up = upcoming(state, today, 30);
  if (isNow && up.length) {
    html += `<h2>Próximos 30 dias</h2><div class="card list">` + up.slice(0, 8).map(eventHtml).join('') + `</div>`;
  }
  return html;
}

function planHtml(p) {
  const e = p.expense;
  const c = catById(e.category);
  const where = p.card ? p.card.name : METHODS[e.method];
  const ends = p.finished ? 'quitado' : p.endsThisMonth ? 'termina este mês' : `termina em ${monthYearShort(p.endYm)}`;
  return `<button class="item plan" data-act="edit-expense" data-id="${e.id}">
    <span class="ic" style="background:${c.color}22">${c.icon}</span>
    <div class="mid"><b>${esc(e.desc || c.name)}</b>
      <span>${esc(where)} · ${p.doneCount} de ${p.n} pagas · ${ends}</span>
      <div class="meter thin" style="--c:${p.card?.color || 'var(--accent)'}"><i style="width:${(p.doneCount / p.n) * 100}%"></i></div></div>
    <div class="val">${money(p.remaining)}<small>${p.leftCount}x ${money(p.perMonth)}</small></div></button>`;
}

function alertHtml(a) {
  const act = !a.action ? '' : a.action.pay
    ? `<button class="btn small" data-act="pay-item" data-key="${esc(a.action.pay)}" data-paid="0">Paguei</button>`
    : `<button class="btn small" data-act="pay" data-card="${a.action.card}" data-key="${a.action.key}">Paguei</button>`;
  return `<div class="alert ${a.level}">${icon('bell')}<span>${esc(a.text)}</span>${act}</div>`;
}
function eventHtml(e) {
  const map = {
    renda: { ic: icon('in'), cls: 'good', sign: '+' },
    fatura: { ic: icon('card'), cls: 'bad', sign: '−' },
    fechamento: { ic: icon('card'), cls: 'muted', sign: '' },
    conta: { ic: icon('repeat'), cls: '', sign: '−' },
    fim: { ic: '🎉', cls: 'good', sign: '' },
  }[e.type];
  const sub = e.type === 'fechamento' ? `fatura em ${money(e.amount)} até agora` : dayLabel(e.date);
  return `<div class="item" style="cursor:default"><span class="ic ${map.cls}">${map.ic}</span>
    <div class="mid"><b>${esc(e.title)}</b><span>${e.type === 'fechamento' ? dayLabel(e.date) + ' · ' + sub : sub}</span></div>
    <div class="val ${map.cls === 'muted' ? 'muted' : map.cls}">${map.sign}${money(e.amount)}</div></div>`;
}

// ---------- Gastos ----------
function viewExpenses() {
  let list = expensesIn(state, ym);
  const chips = [['todos', 'Todas'], ['fixas', 'Fixas'], ['credito', 'Crédito'], ['pix', 'Pix'], ['debito', 'Débito']];
  if (!chips.some(([id]) => id === filter)) filter = 'todos';
  if (filter === 'fixas') list = list.filter((x) => x.expense.recurring);
  else if (filter === 'credito') list = list.filter((x) => x.expense.method === 'cartao');
  else if (filter !== 'todos') list = list.filter((x) => x.expense.method === filter);
  const total = round2(list.reduce((s, x) => s + x.amount, 0));
  const unpaid = round2(list.reduce((s, x) => s + x.amount - itemPaid(x).paidAmount, 0));
  let html = `<div class="top">${monthNav()}</div>
    <div class="chips">${chips.map(([id, n]) => `<button class="chip ${filter === id ? 'on' : ''}" data-act="filter" data-f="${esc(id)}">${esc(n)}</button>`).join('')}</div>
    <div class="total-line"><span class="muted">${list.length} ${list.length === 1 ? 'gasto' : 'gastos'} em compras do mês</span><b>${money(total)}</b></div>
    ${unpaid > 0 ? `<div class="fx-sum" style="margin:0 2px 6px"><span class="good">Pago ${money(round2(total - unpaid))}</span><span class="warn">A pagar ${money(unpaid)}</span></div>` : ''}`;
  if (!list.length) return html + `<div class="card empty"><div class="emoji">🧾</div><p>Nenhum gasto neste mês${filter !== 'todos' ? ' com esse filtro' : ''}.</p><button class="btn primary" data-act="new-expense">Lançar gasto</button></div>`;
  let lastDay = '';
  html += `<div class="card list" style="padding-top:2px">`;
  for (const x of list) {
    if (x.date !== lastDay) { html += `<div class="day">${dayLabelCap(x.date)}</div>`; lastDay = x.date; }
    html += expenseItem(x);
  }
  return html + `</div><p class="muted small" style="margin-top:10px">Toque no círculo para marcar como pago. Compras no cartão aparecem pela data da compra; o círculo delas marca a fatura inteira em que a compra caiu.</p>`;
}
// ---------- Perfil ----------
function profileButton() {
  const p = financialProfile(state, today);
  return `<button class="profile-btn" data-view="perfil" aria-label="Seu perfil financeiro"${p ? ` style="--c:${p.level.color}"` : ''}>
    <span>${p ? p.level.emoji : '👤'}</span></button>`;
}
let profTab = 'nota';
function viewProfile() {
  const p = financialProfile(state, today);
  let html = `<div class="top"><button class="icon-btn" data-view="inicio" aria-label="Voltar">${icon('left')}</button><h1 style="flex:1">Seu perfil</h1></div>`;
  if (p) {
    const tabs = [['nota', 'Nota'], ['plano', 'Plano Mestre'], ['metas', 'Metas']];
    html += `<div class="chips seg" role="tablist">${tabs.map(([id, n]) => `<button class="chip ${profTab === id ? 'on' : ''}" role="tab" aria-selected="${profTab === id}" data-act="ptab" data-t="${id}">${n}</button>`).join('')}</div>`;
    if (profTab === 'plano') return html + viewPlan();
    if (profTab === 'metas') return html + viewGoals();
  }
  if (!p) return html + `<div class="card empty"><div class="emoji">👤</div><p>Cadastre suas rendas e lance alguns gastos. O app vai dizer em que perfil você está, de "Mestre das finanças" até "No fundo do poço", e atualiza sozinho a cada lançamento.</p><button class="btn primary" data-act="add-menu">Começar</button></div>`;
  const L = p.level;
  html += `<div class="card profile-hero" style="--c:${L.color}">
    <div class="profile-emoji">${L.emoji}</div>
    <div class="profile-name">${L.name}</div>
    <p class="muted">${L.text}</p>
    <div class="profile-score"><b>${p.score}</b><span>/100</span></div>
    <div class="meter"><i style="width:${p.score}%;background:${L.color}"></i></div>
    <span class="muted small">${p.next ? `Faltam ${p.toNext} ${p.toNext === 1 ? 'ponto' : 'pontos'} para "${p.next.name}" ${p.next.emoji}` : 'Você está no topo. Agora é manter! 🎉'}</span>
  </div>`;
  html += `<h2>O que pesou na nota</h2><div class="card list">` + p.factors.map((f) => `<div class="item" style="cursor:default">
    <span class="ic ${f.good ? 'good' : 'bad'}">${f.good ? '✓' : '!'}</span>
    <div class="mid"><b>${esc(f.text)}</b><span>${esc(f.detail)}</span></div>
    ${f.points ? `<div class="val ${f.points > 0 ? 'good' : 'bad'}">${f.points > 0 ? '+' : ''}${f.points}</div>` : ''}</div>`).join('') + `</div>`;
  html += `<h2>Evolução</h2><div class="card"><div class="evo">` + p.history.map((h) => {
    const lv = h.score === null ? null : levelOf(h.score);
    return `<div class="evo-col ${h.current ? 'cur' : ''}"><div class="evo-bar"><i style="height:${h.score ?? 0}%;background:${lv ? lv.color : 'var(--line)'}"></i></div>
      <span class="evo-emoji">${lv ? lv.emoji : '·'}</span><span class="evo-m">${monthShort(h.ym)}</span></div>`;
  }).join('') + `</div><p class="muted small" style="margin-top:8px">Nota de cada mês pelo quanto sobrou do que entrou.</p></div>`;
  html += `<h2>Os níveis</h2><div class="card list">` + PROFILE_LEVELS.map((l) => `<div class="item level ${l === L ? 'on' : ''}" style="cursor:default;--c:${l.color}">
    <span class="ic">${l.emoji}</span><div class="mid"><b>${l.name}</b><span>${l.text}</span></div><div class="val muted small">${l.min}+</div></div>`).join('') + `</div>`;
  return html + `<p class="muted small" style="margin-top:10px">A nota muda sozinha a cada gasto, renda ou fatura paga. A base é quanto sobra do que você ganha (este mês e os dois anteriores). Perdem pontos: fatura atrasada, limite do cartão quase no fim e muita renda presa em parcelas ou contas fixas.</p>`;
}

// ---------- Plano para Mestre ----------
function viewPlan() {
  const pl = masterPlan(state, today);
  const master = PROFILE_LEVELS[0];
  let html = '';
  if (pl.income <= 0) return `<div class="card empty"><div class="emoji">🧭</div><p>Cadastre suas rendas para o app montar o plano.</p><button class="btn primary" data-act="new-income">Adicionar renda</button></div>`;
  const fill = pl.target > 0 ? Math.max(0, Math.min(1, pl.now / pl.target)) : 0;
  const when = pl.monthsToMaster === null ? '' : pl.monthsToMaster === 0 ? 'já neste mês' : pl.monthsToMaster === 1 ? 'no mês que vem' : `em ${pl.monthsToMaster} meses (${monthYearShort(addMonths(ymOf(today), pl.monthsToMaster))})`;
  html += `<div class="card plan-hero" style="--c:${master.color}">
    <div class="row"><span class="muted small">${pl.isMaster ? 'Você já é' : 'Rumo a'}</span><span class="muted small">nota ${pl.score}/100</span></div>
    <div class="plan-title">${master.emoji} ${master.name}</div>
    <div class="grid2" style="margin-top:12px">
      <div class="stat"><span class="lab">Guardar por mês</span><b>${money(pl.target)}</b></div>
      <div class="stat"><span class="lab">Sobra este mês</span><b class="${pl.now >= pl.target ? 'good' : pl.now < 0 ? 'bad' : ''}">${money(pl.now)}</b></div>
    </div>
    <div class="meter" style="margin-top:12px"><i style="width:${Math.round(fill * 100)}%;background:var(--c)"></i></div>
    <p class="small" style="margin-top:6px">${pl.gap > 0 ? `Faltam <b>${money(pl.gap)}</b> este mês para chegar a ${Math.round(MASTER_RATE * 100)}% do que entra.` : `Este mês você já guarda ${Math.round(MASTER_RATE * 100)}% ou mais do que entra. 👏`}
    ${when && !pl.isMaster ? ` Guardando ${money(pl.target)} por mês${pl.blockers ? ' e resolvendo os itens abaixo' : ''}, você chega a Mestre <b>${when}</b>.` : ''}</p>
    <p class="muted small" style="margin-top:4px">A nota olha este mês e os 2 anteriores, por isso leva um tempo para subir. Os cortes abaixo usam a média de ${pl.capacity.months} ${pl.capacity.months === 1 ? 'mês' : 'meses'}.</p></div>`;
  html += `<h2>Passo a passo</h2><div class="card list">` + pl.steps.map((s) => `<div class="item" style="cursor:default">
    <span class="ic ${s.done ? 'good' : ''}">${s.done ? '✓' : '○'}</span>
    <div class="mid"><b>${esc(s.text)}</b><span>${esc(s.detail)}</span></div>
    ${s.id === 'reserva' && !s.done && !(state.goals || []).some((g) => /reserva|emerg/i.test(g.name)) ? `<button class="btn small" data-act="new-reserve">Criar</button>` : ''}</div>`).join('') + `</div>`;
  if (pl.cuts.length) {
    html += `<h2>Onde cortar</h2><div class="card list">` + pl.cuts.map((c) => {
      const cat = catById(c.cat);
      return `<div class="item" style="cursor:default"><span class="ic" style="background:${cat.color}22">${cat.icon}</span>
        <div class="mid"><b>${cat.name}</b><span>de ${money(c.avg)} para ${money(round2(c.avg - c.cut))} por mês</span></div>
        <div class="val good">−${money(c.cut)}</div></div>`;
    }).join('') + `</div>`;
    if (pl.uncovered > 0) html += `<p class="muted small" style="margin-top:8px">Só cortando gastos do dia a dia faltam ${money(pl.uncovered)}. Para fechar a conta: renegociar contas fixas, quitar parcelas ou buscar uma renda extra.</p>`;
  }
  html += `<h2>Dicas para poupar</h2><div class="card list">` + savingTips(state, today).map((t) => `<div class="item tip" style="cursor:default">
    <span class="ic">${t.icon}</span><div class="mid"><b>${esc(t.title)}</b><span>${esc(t.text)}</span></div></div>`).join('') + `</div>`;
  return html;
}

// ---------- Metas ----------
const GOAL_LABEL = { tranquila: ['Tranquila', 'paga'], apertada: ['Apertada', 'fechada'], dificil: ['Difícil', 'atrasada'], vencida: ['Prazo passou', 'atrasada'] };
function viewGoals() {
  const goals = state.goals || [];
  const cap = savingCapacity(state, today);
  const plans = goals.map((g) => ({ g, p: goalPlan(g, cap.sobra, today) }));
  const need = round2(plans.filter((x) => !x.p.done && x.p.perMonth).reduce((s, x) => s + x.p.perMonth, 0));
  let html = `<div class="card">
    <div class="row"><span class="muted small">Costuma sobrar por mês</span><b class="${cap.sobra < 0 ? 'bad' : 'good'}">${money(cap.sobra)}</b></div>
    ${need ? `<div class="row" style="margin-top:6px"><span class="muted small">Suas metas com prazo pedem</span><b class="${need > cap.sobra ? 'bad' : ''}">${money(need)}/mês</b></div>` : ''}
    <p class="muted small" style="margin-top:8px">${cap.sobra <= 0 ? 'Hoje não está sobrando dinheiro. Veja o Plano Mestre para abrir espaço antes de criar metas.' : need > cap.sobra ? 'As metas pedem mais do que sobra. Estique os prazos ou priorize uma de cada vez.' : `Um ritmo realista é guardar até metade do que sobra: ${money(round2(cap.sobra / 2))} por mês.`}</p></div>`;
  html += `<h2>Suas metas <button class="link" data-act="new-goal">+ Nova meta</button></h2>`;
  if (!goals.length) {
    html += `<div class="card empty"><div class="emoji">🎯</div><p>Defina quanto quer juntar e, se quiser, até quando. O app diz quanto guardar por mês e se cabe no seu bolso.</p>
      <button class="btn primary" data-act="new-goal">Criar meta</button>
      ${cap.out > 0 ? `<button class="btn" data-act="new-reserve">Reserva de emergência</button>` : ''}</div>`;
    return html;
  }
  for (const { g, p } of plans) {
    let plan;
    if (p.done) plan = `<span class="good">Meta batida! 🎉</span>`;
    else if (g.deadline) {
      const [lab, cls] = GOAL_LABEL[p.status];
      plan = p.status === 'vencida' ? `<span class="pill ${cls}">${lab}</span> Faltaram ${money(p.remaining)}. Edite o prazo para refazer o plano.`
        : `Guarde <b>${money(p.perMonth)}</b> por mês até ${monthYearShort(g.deadline)} <span class="pill ${cls}">${lab}</span>`;
      if (p.status !== 'tranquila' && p.eta) plan += `<br><span class="muted">No ritmo confortável (${money(p.comfy)}/mês), chega em ${monthYearShort(p.eta)}.</span>`;
    } else plan = p.eta ? `Guardando <b>${money(p.comfy)}</b> por mês (metade do que sobra), chega em <b>${monthYearShort(p.eta)}</b>.` : 'Sem sobra no mês por enquanto: veja o Plano Mestre.';
    html += `<div class="card goal" style="margin-bottom:10px">
      <button class="goal-head" data-act="edit-goal" data-id="${g.id}"><span class="goal-emoji">${esc(g.emoji || '🎯')}</span><span class="mid"><b>${esc(g.name)}</b><span class="muted small">${money(g.saved || 0)} de ${money(g.target)}</span></span><span class="goal-pct">${Math.round(p.pct * 100)}%</span></button>
      <div class="meter"><i style="width:${Math.round(p.pct * 100)}%;background:${p.done ? 'var(--good)' : 'var(--accent)'}"></i></div>
      <p class="small" style="margin:6px 0 10px">${plan}</p>
      ${p.done ? '' : `<button class="btn small primary" data-act="goal-deposit" data-id="${g.id}">+ Guardei</button>`}</div>`;
  }
  return html;
}
const GOAL_EMOJIS = ['🎯', '🛟', '✈️', '🏠', '🚗', '🎓', '💍', '📱', '🎁', '🏖️'];
function goalForm(g, preset = {}) {
  const isNew = !g;
  g ||= { name: '', target: '', saved: 0, deadline: '', emoji: '🎯', ...preset };
  const cap = savingCapacity(state, today);
  const body = `
    <div class="field">Nome da meta<input name="name" maxlength="40" placeholder="Ex.: Viagem, Reserva, Carro" value="${esc(g.name)}" autofocus></div>
    <div class="field">Ícone${chipGroup('emoji', GOAL_EMOJIS.map((e) => [e, e]), g.emoji || '🎯')}</div>
    <div class="field">Quanto quer juntar<input name="target" inputmode="decimal" placeholder="R$ 0,00" value="${g.target === '' ? '' : String(g.target).replace('.', ',')}"></div>
    <div class="field">Quanto já tem guardado<input name="saved" inputmode="decimal" placeholder="R$ 0,00" value="${g.saved ? String(g.saved).replace('.', ',') : ''}"></div>
    <div class="field">Até quando (opcional)<input type="month" name="deadline" min="${ymOf(today)}" value="${g.deadline || ''}"></div>
    <p class="hint" id="goal-hint"></p>`;
  const extra = isNew ? '' : `<div class="btn-row"><button type="button" class="btn danger" data-act="del-goal" data-id="${g.id}">Apagar meta</button></div>`;
  openSheet(isNew ? 'Nova meta' : 'Editar meta', body, (fd) => {
    const name = fd.get('name').trim();
    if (!name) return 'Dê um nome para a meta.';
    const target = parseMoney(fd.get('target'));
    if (!(target > 0)) return 'Digite quanto quer juntar.';
    const saved = fd.get('saved') ? parseMoney(fd.get('saved')) : 0;
    if (!(saved >= 0)) return 'O valor guardado não está certo.';
    const data = { name, target, saved, deadline: fd.get('deadline') || '', emoji: fd.get('emoji') || '🎯' };
    state.goals ||= [];
    if (isNew) state.goals.push({ id: uid(), created: Date.now(), ...data });
    else Object.assign(state.goals.find((x) => x.id === g.id), data);
    persist();
    toast(isNew ? 'Meta criada' : 'Meta atualizada');
  }, { extra });
  const sync = () => {
    const f = form.elements;
    const t = parseMoney(f.target.value), sv = f.saved.value ? parseMoney(f.saved.value) : 0;
    let hint = '';
    if (t > 0) {
      const p = goalPlan({ target: t, saved: sv || 0, deadline: f.deadline.value }, cap.sobra, today);
      if (p.done) hint = 'Você já tem esse valor. 🎉';
      else if (f.deadline.value) {
        hint = `Guarde ${money(p.perMonth)} por mês (${p.monthsLeft} ${p.monthsLeft === 1 ? 'mês' : 'meses'}). `;
        hint += { tranquila: 'Cabe tranquilo no que costuma sobrar.', apertada: 'Dá, mas fica apertado.', dificil: cap.sobra > 0 ? `Difícil: costuma sobrar ${money(cap.sobra)}.${p.eta ? ` Prazo realista: ${monthYearShort(p.eta)}.` : ''}` : 'Hoje não está sobrando dinheiro.', vencida: 'Esse mês já passou.' }[p.status];
      } else hint = p.eta ? `Sem prazo: guardando ${money(p.comfy)} por mês (metade do que costuma sobrar), chega em ${monthYearShort(p.eta)}.` : 'Hoje não está sobrando dinheiro para guardar.';
    }
    $('#goal-hint').textContent = hint;
  };
  form.oninput = sync;
  sync();
}
function goalDeposit(g) {
  openSheet(`${esc(g.emoji || '🎯')} ${esc(g.name)}`, `
    <div class="field"><span>Valor</span><input class="money-in" name="amount" inputmode="decimal" placeholder="R$ 0,00" autofocus aria-label="Valor"></div>
    <div class="field">${chipGroup('dir', [['in', 'Guardei'], ['out', 'Tirei da meta']], 'in')}</div>
    <p class="muted small">Guardado até agora: ${money(g.saved || 0)} de ${money(g.target)}.</p>`, (fd) => {
    const v = parseMoney(fd.get('amount'));
    if (!(v > 0)) return 'Digite o valor.';
    const out = fd.get('dir') === 'out';
    g.saved = round2(Math.max(0, (g.saved || 0) + (out ? -v : v)));
    persist();
    toast(out ? `Retirado ${money(v)} de ${g.name}` : g.saved >= g.target ? `Meta "${g.name}" batida! 🎉` : `✓ ${money(v)} guardados em ${g.name}`, 3000);
  }, { submitLabel: 'Salvar' });
  form.oninput = null;
}

// ---------- Despesas fixas ----------
const fixKey = (id, ymKey) => `fixa:${id}:${ymKey}`;
function fixedStatus(e, ymKey) {
  if (e.method === 'cartao') return { kind: 'cartao' };
  if (state.paid[fixKey(e.id, ymKey)]) return { kind: 'paga' };
  const due = dateIn(ymKey, +e.date.slice(8));
  const d = daysBetween(today, due);
  if (d < 0) return { kind: 'atrasada', days: -d };
  return { kind: 'aberta', days: d };
}
function viewFixed() {
  const cur = ymOf(today);
  let html = `<div class="top"><h1>Despesas fixas</h1><button class="btn small primary" data-act="new-fixed">+ Fixa</button></div>`;
  const all = state.expenses.filter((e) => e.recurring);
  if (!all.length) return html + `<div class="card empty"><div class="emoji">🔁</div><p>Contas que se repetem todo mês: aluguel, condomínio, internet, luz, escola, academia, assinaturas. Cadastre uma vez e o app conta em todos os meses.</p><button class="btn primary" data-act="new-fixed">Adicionar despesa fixa</button></div>`;
  const active = all.filter((e) => (!e.endYm || e.endYm >= cur) && ymOf(e.date) <= cur).sort((a, b) => +a.date.slice(8) - +b.date.slice(8));
  const future = all.filter((e) => ymOf(e.date) > cur);
  const ended = all.filter((e) => e.endYm && e.endYm < cur);
  const total = round2(active.reduce((s, e) => s + e.amount, 0));
  const st = active.map((e) => ({ e, s: fixedStatus(e, cur) }));
  const paid = round2(st.filter((x) => x.s.kind === 'paga' || x.s.kind === 'cartao').reduce((s, x) => s + x.e.amount, 0));
  const late = st.filter((x) => x.s.kind === 'atrasada');
  html += `<div class="card"><span class="muted small">Total fixo de ${monthName(cur).split(' ')[0]}</span><div style="font-size:clamp(22px,7vw,26px);font-weight:750">${money(total)}</div>
    <div class="fx-sum"><span class="good">Pago ${money(paid)}</span><span>Falta ${money(round2(total - paid))}</span></div>
    ${total ? `<div class="meter thin"><i style="width:${Math.round((paid / total) * 100)}%;background:var(--accent)"></i></div>` : ''}
    ${late.length ? `<p class="bad small" style="margin-top:8px">${late.length === 1 ? '1 conta atrasada' : `${late.length} contas atrasadas`}: ${late.map((x) => esc(x.e.desc || catById(x.e.category).name)).join(', ')}</p>` : paid === total && total ? `<p class="good small" style="margin-top:8px">Tudo pago este mês 🎉</p>` : ''}</div>`;
  const row = (e, s, note) => {
    const c = catById(e.category);
    const card = state.cards.find((k) => k.id === e.cardId);
    const how = e.method === 'cartao' ? (card ? card.name : 'Cartão removido') : METHODS[e.method];
    const d = +e.date.slice(8);
    let status = note, pill = '';
    if (!note) {
      if (s.kind === 'paga') { status = 'paga este mês'; pill = 'paga'; }
      else if (s.kind === 'cartao') { status = 'vai na fatura do cartão'; }
      else if (s.kind === 'atrasada') { status = `atrasada há ${s.days} ${s.days === 1 ? 'dia' : 'dias'}`; pill = 'atrasada'; }
      else status = s.days === 0 ? 'vence hoje' : `vence em ${s.days} ${s.days === 1 ? 'dia' : 'dias'}`;
    }
    const check = !note && s.kind !== 'cartao'
      ? `<button class="fx-check ${s.kind === 'paga' ? 'on' : s.kind === 'atrasada' ? 'late' : ''}" data-act="fix-pay" data-id="${e.id}" aria-label="${s.kind === 'paga' ? 'Desmarcar pagamento de' : 'Marcar como paga:'} ${esc(e.desc || c.name)}">${s.kind === 'paga' ? '✓' : ''}</button>`
      : (note ? '' : '<span class="fx-check-space" aria-hidden="true"></span>');
    return `<div class="fx-row ${s?.kind === 'paga' ? 'done' : ''}" ${note ? 'style="opacity:.55"' : ''}>
      ${check}
      <button class="item" data-act="edit-expense" data-id="${e.id}">
      <span class="ic" style="background:${c.color}22">${c.icon}</span>
      <div class="mid"><b>${esc(e.desc || c.name)}</b><span>dia ${d} · ${esc(how)} · <em class="${pill === 'atrasada' ? 'bad' : pill === 'paga' ? 'good' : ''}">${status}</em></span></div>
      <div class="val">${money(e.amount)}</div></button></div>`;
  };
  if (active.length) html += `<h2>${capFirst(monthName(cur))}</h2><div class="card list">${st.map((x) => row(x.e, x.s)).join('')}</div>`;
  if (future.length) html += `<h2>Começam depois</h2><div class="card list">${future.map((e) => row(e, null, `começa em ${monthYearShort(ymOf(e.date))}`)).join('')}</div>`;
  if (ended.length) html += `<h2>Encerradas</h2><div class="card list">${ended.map((e) => row(e, null, `até ${monthYearShort(e.endYm)}`)).join('')}</div>`;
  return html + `<p class="muted small" style="margin-top:10px">Toque no círculo para marcar como paga. Todo mês as contas voltam a ficar em aberto. Toque no nome para mudar o valor ou usar "Parar de repetir".</p>`;
}

function addMenu() {
  const opt = (act, ic, title, sub, cls = '') => `<button type="button" class="item" data-act="${act}"><span class="ic ${cls}">${ic}</span><div class="mid"><b>${title}</b><span>${sub}</span></div></button>`;
  openSheet('Adicionar', `<div class="list">
    ${opt('new-expense', icon('out'), 'Gasto', 'Compra, Pix, débito, boleto, parcelado', 'bad')}
    ${opt('new-income', icon('in'), 'Renda', 'Salário, honorários, freela, ganho avulso', 'good')}
    ${opt('new-fixed', icon('repeat'), 'Despesa fixa', 'Conta que se repete todo mês')}
  </div>`, null);
}

function expenseItem(x) {
  const e = x.expense;
  const c = catById(e.category);
  const card = state.cards.find((k) => k.id === e.cardId);
  let how = e.method === 'cartao' ? (card ? card.name : 'Cartão removido') : METHODS[e.method];
  if (x.n > 1) {
    const per = money(splitInstallments(e.amount, x.n)[x.n - 1]);
    if (e.method !== 'cartao') how += ` · parcela ${x.k} de ${x.n}`;
    else if (x.k > 1) how += ` · parcelas ${x.k} a ${x.n} de ${per}`;
    else how += ` · ${x.n}x de ${per}`;
  }
  if (e.recurring) how += ' · todo mês';
  const st = itemPaid(x);
  const late = !st.paid && x.date < today;
  const label = st.card ? (st.parts > 1 ? (st.paidParts ? `${st.paidParts} de ${st.parts} faturas pagas` : 'na fatura') : st.paid ? 'fatura paga' : 'na fatura') : st.paid ? 'pago' : late ? 'atrasado' : 'a pagar';
  const cls = st.paid ? 'good' : late ? 'bad' : st.card ? '' : 'warn';
  const btn = st.card
    ? `data-act="inv-toggle" data-card="${st.card.id}" data-key="${st.key}"`
    : `data-act="pay-item" data-key="${esc(st.key)}" data-paid="${st.paid ? 1 : 0}"`;
  return `<div class="fx-row g ${st.paid ? 'done' : ''}">
    <button class="fx-check ${st.paid ? 'on' : late ? 'late' : ''}" ${btn} aria-label="${st.paid ? 'Desmarcar pagamento de' : 'Marcar como pago:'} ${esc(e.desc || c.name)}">${st.paid ? '✓' : ''}</button>
    <button class="item" data-act="edit-expense" data-id="${e.id}">
    <span class="ic" style="background:${c.color}22">${c.icon}</span>
    <div class="mid"><b>${esc(e.desc || c.name)}</b><span>${esc(how)} · <em class="${cls}">${label}</em></span></div>
    <div class="val">${money(x.amount)}</div></button></div>`;
}
// Pago ou não: fora do cartão pela própria marcação; no cartão, pela fatura em que a compra caiu.
function itemPaid(x) {
  const e = x.expense;
  if (e.method === 'cartao') {
    const card = state.cards.find((k) => k.id === e.cardId);
    if (!card) return { paid: false, key: '' };
    const key = invoiceKey(card, x.date);
    const inv = invoice(state, card, key, today);
    // compra parcelada: conta como pago só o que já caiu em fatura paga
    const parts = installmentsOf(e);
    const paidParts = parts.filter((p) => invoice(state, card, addMonths(key, p.offset), today).paid);
    const paidAmount = round2(paidParts.reduce((s, p) => s + p.amount, 0));
    return { paid: inv.paid, card, key, inv, parts: parts.length, paidParts: paidParts.length, paidAmount: Math.min(paidAmount, x.amount) };
  }
  const paid = isPaidDirect(state, x);
  return { paid, key: payKey(x), paidAmount: paid ? x.amount : 0 };
}

// ---------- Cartões ----------
function viewCards() {
  let html = `<div class="top"><h1>Cartões</h1><button class="btn small primary" data-act="new-card">+ Cartão</button></div>`;
  if (!state.cards.length) return html + `<div class="card empty"><div class="emoji">💳</div><p>Cadastre seus cartões com limite e datas de fechamento e vencimento. O app calcula as faturas sozinho.</p><button class="btn primary" data-act="new-card">Adicionar cartão</button></div>`;
  for (const c of state.cards) {
    const u = cardUsage(state, c, today);
    const cur = currentKey(c, today);
    // fatura a pagar: a mais antiga em aberto que já fechou, senão a atual
    let show = invoice(state, c, addMonths(cur, -1), today);
    if (show.paid || show.total <= 0) show = invoice(state, c, cur, today);
    const left = daysBetween(today, show.due);
    const when = show.status === 'paga' ? 'paga' : show.status === 'atrasada' ? `venceu ${dayMonth(show.due)}` : left === 0 ? 'vence hoje' : `vence em ${left} ${left === 1 ? 'dia' : 'dias'}`;
    html += `<button class="card ccard" style="--c:${c.color}" data-act="open-card" data-id="${c.id}">
      <div class="head"><b>${esc(c.name)}</b><span class="muted small">fecha dia ${c.closingDay} · vence dia ${c.dueDay}</span></div>
      <div class="meter ${u.pct >= 0.8 ? 'hot' : ''}"><i style="width:${Math.min(100, u.pct * 100)}%"></i></div>
      <div class="row"><span class="muted">Usado ${money(u.used)}</span><span class="${u.available < 0 ? 'bad' : 'muted'}">Livre <b style="color:${u.available < 0 ? 'var(--bad)' : 'var(--text)'}">${money(u.available)}</b></span></div>
      <div class="inv-line"><div><span class="muted small">Fatura de ${monthName(show.key).split(' ')[0]}</span><br><span class="pill ${show.status}">${cap(show.status)} · ${when}</span></div><b style="font-size:18px">${money(show.total)}</b></div>
    </button>`;
  }
  return html + `<p class="muted small">Toque em um cartão para ver as compras de cada fatura e marcar como paga.</p>`;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

// ---------- Rendas ----------
function viewIncomes() {
  let html = `<div class="top"><h1>Rendas</h1><button class="btn small primary" data-act="new-income">+ Renda</button></div>`;
  if (!state.incomes.length) return html + `<div class="card empty"><div class="emoji">💰</div><p>Cadastre o que você recebe: salário, vale, aluguel, bicos. Pode ter mais de uma renda e mais de uma data por mês.</p><button class="btn primary" data-act="new-income">Adicionar renda</button></div>`;
  const monthly = round2(state.incomes.filter((r) => r.recurring && (!r.endYm || r.endYm >= ymOf(today)) && (!r.startYm || r.startYm <= ymOf(today))).reduce((s, r) => s + r.amount, 0));
  const thisMonth = incomesIn(state, ymOf(today));
  html += `<div class="card"><span class="muted small">Renda por mês hoje</span><div style="font-size:26px;font-weight:750" class="good">${money(monthly)}</div>
    <span class="muted small">Neste mês entram ${money(thisMonth.reduce((s, i) => s + i.amount, 0))} no total</span></div>`;
  html += `<h2>Suas rendas</h2><div class="card list">`;
  for (const r of state.incomes) {
    const ended = r.endYm && r.endYm < ymOf(today);
    let tempInfo = '';
    if (r.months) {
      const cur = ymOf(today);
      if (cur < r.startYm) tempInfo = ` · por ${r.months} meses, começa em ${monthYearShort(r.startYm)}`;
      else if (ended) tempInfo = ` · ${r.months} meses (${monthYearShort(r.startYm)} a ${monthYearShort(r.endYm)})`;
      else tempInfo = ` · mês ${monthsBetween(r.startYm, cur) + 1} de ${r.months}, termina em ${monthYearShort(r.endYm)}`;
    }
    const when = r.recurring ? `${r.months ? 'por um tempo' : 'todo mês'}, dia ${(r.days || [r.day]).join(' e ')}${r.days?.length > 1 ? (r.split ? ' (dividido)' : ' (cada dia)') : ''}` : `uma vez, ${dayMonth(r.date)}/${r.date.slice(0, 4)}`;
    html += `<button class="item" data-act="edit-income" data-id="${r.id}" ${ended ? 'style="opacity:.5"' : ''}>
      <span class="ic good">${icon(r.recurring ? 'repeat' : 'in')}</span>
      <div class="mid"><b>${esc(r.name)}</b><span>${when}${tempInfo}${ended ? ' · encerrada' : ''}</span></div>
      <div class="val good">${money(r.amount)}</div></button>`;
  }
  html += `</div>`;
  if (thisMonth.length) {
    html += `<h2>Recebimentos de ${monthName(ymOf(today)).split(' ')[0]}</h2><div class="card list">` +
      thisMonth.map((i) => `<div class="item" style="cursor:default"><span class="ic ${i.date <= today ? 'good' : 'muted'}">${icon('in')}</span><div class="mid"><b>${esc(i.income.name)}</b><span>${dayLabel(i.date)}${i.date <= today ? ' · recebido' : ''}</span></div><div class="val good">${money(i.amount)}</div></div>`).join('') + `</div>`;
  }
  return html;
}

// ---------- Ajustes ----------
function viewSettings() {
  const canNotify = 'Notification' in window;
  const th = state.settings.theme || 'dark';
  return `<div class="top"><button class="icon-btn" data-view="inicio" aria-label="Voltar">${icon('left')}</button><h1 style="flex:1">Ajustes</h1></div>
    <div class="card" style="margin-bottom:12px">
      <b>Tema</b>
      <div class="theme-pick" role="radiogroup" aria-label="Tema">
        <button class="theme-opt ${th === 'dark' ? 'on' : ''}" data-act="theme" data-t="dark" role="radio" aria-checked="${th === 'dark'}"><span class="sw dark"><img src="${iconBase()}icon.svg" alt=""></span>Escuro</button>
        <button class="theme-opt ${th === 'light' ? 'on' : ''}" data-act="theme" data-t="light" role="radio" aria-checked="${th === 'light'}"><span class="sw light"><img src="${iconBase()}icon-light.svg" alt=""></span>Claro</button>
      </div>
    </div>
    <div class="card">
      <b>Lembretes</b>
      <p class="muted small" style="margin:6px 0 10px">Avisa quando uma fatura está para vencer ou o limite está perto do fim. O aviso aparece quando o app é aberto ou está aberto; o celular não deixa um app da web avisar com ele fechado.</p>
      ${canNotify ? `<label class="check"><input type="checkbox" id="opt-notify" ${state.settings.notify ? 'checked' : ''}> Mostrar notificações do celular</label>` : `<p class="muted small">Este navegador não permite notificações. No iPhone, primeiro adicione o app à Tela de Início.</p>`}
    </div>
    <h2>Seus dados</h2>
    <div class="card">
      <p class="muted small" style="margin-bottom:10px">Tudo fica guardado só neste aparelho. Faça uma cópia de segurança de vez em quando, para não perder nada se trocar de celular ou limpar o navegador.</p>
      <div class="btn-row" style="margin-top:0"><button class="btn" data-act="export">Salvar cópia</button><button class="btn" data-act="import">Restaurar cópia</button></div>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
      <button class="btn danger block" style="margin-top:10px" data-act="reset">Apagar todos os dados</button>
    </div>
    <h2>Como instalar no celular</h2>
    <div class="card muted small" style="line-height:1.6">
      <b style="color:var(--text)">iPhone (Safari):</b> toque em Compartilhar e depois em "Adicionar à Tela de Início".<br>
      <b style="color:var(--text)">Android (Chrome):</b> toque nos três pontos e depois em "Instalar app" ou "Adicionar à tela inicial".
    </div>
    <p class="muted small" style="text-align:center;margin-top:18px">Meu Bolso · usando desde ${dayMonth(state.since)}/${state.since.slice(0, 4)}</p>`;
}

// ---------- folha / formulários ----------
const sheet = $('#sheet');
const form = $('#sheet-form');
let onSubmit = null;
function openSheet(title, body, submit, { submitLabel = 'Salvar', extra = '' } = {}) {
  form.innerHTML = `<div class="sheet-head"><h3>${title}</h3><button type="button" class="icon-btn" data-act="close" aria-label="Fechar">${icon('x')}</button></div>
    ${body}<div class="err" id="f-err"></div>
    ${submit ? `<button class="btn primary block" type="submit">${submitLabel}</button>` : ''}${extra}`;
  onSubmit = submit;
  clearTimeout(closeSheet.t);
  sheet.classList.remove('closing');
  if (!sheet.open) sheet.showModal();
  else { form.classList.remove('morph'); void form.offsetWidth; form.classList.add('morph'); }
  const first = form.querySelector('[autofocus]');
  if (first && matchMedia('(pointer:fine)').matches) first.focus();
}
function closeSheet() {
  if (!sheet.open || sheet.classList.contains('closing')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { sheet.close(); return; }
  sheet.classList.add('closing');
  closeSheet.t = setTimeout(() => { sheet.classList.remove('closing'); if (sheet.open) sheet.close(); }, 230);
}
form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!onSubmit) return;
  const err = onSubmit(new FormData(form));
  if (err) { $('#f-err').textContent = err; return; }
  closeSheet();
  render();
});
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

const chipGroup = (name, options, value) =>
  `<div class="chips wrap" role="radiogroup">${options.map(([v, label]) => `<button type="button" class="chip ${v === value ? 'on' : ''}" data-pick="${name}" data-v="${esc(v)}">${label}</button>`).join('')}</div><input type="hidden" name="${name}" value="${esc(value)}">`;
form.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pick]');
  if (!b) return;
  const name = b.dataset.pick;
  $$(`[data-pick="${name}"]`, form).forEach((x) => x.classList.toggle('on', x === b));
  form.elements[name].value = b.dataset.v;
  form.dispatchEvent(new Event('input'));
});

// ---- gasto ----
function expenseForm(e, preset = {}) {
  const isNew = !e;
  e ||= { amount: '', desc: '', date: today, method: state.cards.length ? 'cartao' : 'pix', cardId: state.cards[0]?.id || '', installments: 1, startAt: 1, category: 'mercado', recurring: false, ...preset };
  const methods = Object.entries(METHODS).map(([k, v]) => [k, k === 'cartao' ? 'Cartão' : v]);
  const n0 = e.installments || 1;
  const body = `
    <div class="field"><span id="amount-label">Valor</span><input class="money-in" name="amount" inputmode="decimal" placeholder="R$ 0,00" value="${e.amount === '' ? '' : String(e.amount).replace('.', ',')}" autofocus aria-label="Valor"></div>
    <div class="field">Descrição<input name="desc" maxlength="60" placeholder="Ex.: mercado do mês" value="${esc(e.desc)}"></div>
    <div class="field">Como pagou${chipGroup('method', methods, e.method)}</div>
    <div id="card-part">
      <div class="field">Qual cartão${state.cards.length ? chipGroup('cardId', state.cards.map((c) => [c.id, esc(c.name)]), e.cardId || state.cards[0].id) : `<span class="warn">Nenhum cartão cadastrado. <button type="button" class="btn small" data-act="new-card">Adicionar cartão</button></span><input type="hidden" name="cardId" value="">`}</div>
    </div>
    <div id="inst-part">
      <div class="field">Parcelas<select name="installments">${Array.from({ length: 60 }, (_, i) => `<option value="${i + 1}" ${n0 === i + 1 ? 'selected' : ''}>${i === 0 ? 'À vista (1x)' : i + 1 + 'x'}</option>`).join('')}</select></div>
      <div id="multi-part">
        <div class="field">O valor digitado é${chipGroup('amountMode', [['total', 'O total'], ['parcela', 'De cada parcela']], 'total')}</div>
        <label class="check"><input type="checkbox" name="ongoing" ${(e.startAt || 1) > 1 ? 'checked' : ''}> Já estava pagando antes (compra ou dívida antiga)</label>
        <div class="field" id="start-part">Em qual parcela está agora<select name="startAt"></select></div>
      </div>
    </div>
    <div class="field">Categoria${chipGroup('category', CATEGORIES.map((c) => [c.id, `${c.icon} ${c.name}`]), e.category)}</div>
    <div class="field"><span id="date-label">Data</span><input type="date" name="date" value="${e.date}" required></div>
    <label class="check" id="rec-row"><input type="checkbox" name="recurring" ${e.recurring ? 'checked' : ''}> Repete todo mês, sem fim (aluguel, internet, assinatura)</label>
    <label class="check" id="paid-row"><input type="checkbox" name="paidNow" ${isNew ? (e.date <= today ? 'checked' : '') : state.paid[`gasto:${e.id}`] === false ? '' : 'checked'}> Já foi pago</label>
    <p class="hint" id="exp-hint"></p>`;
  const extra = isNew ? '' : `<div class="btn-row">${e.recurring && !e.endYm ? `<button type="button" class="btn" data-act="stop-expense" data-id="${e.id}">Parar de repetir</button>` : ''}<button type="button" class="btn danger" data-act="del-expense" data-id="${e.id}">Apagar</button></div>`;
  const read = () => {
    const f = form.elements;
    const recurring = f.recurring.checked;
    const n = recurring ? 1 : +f.installments.value;
    const ongoing = n > 1 && f.ongoing.checked;
    const startAt = ongoing ? Math.min(n, +f.startAt.value || 1) : 1;
    const typed = parseMoney(f.amount.value);
    const total = n > 1 && f.amountMode.value === 'parcela' ? round2(typed * n) : typed;
    return { recurring, n, ongoing, startAt, typed, total, method: f.method.value, card: state.cards.find((c) => c.id === f.cardId?.value), date: f.date.value };
  };
  openSheet(isNew ? (preset.recurring ? 'Nova despesa fixa' : 'Novo gasto') : (e.recurring ? 'Editar despesa fixa' : 'Editar gasto'), body, (fd) => {
    const r = read();
    if (!(r.typed > 0)) return 'Digite o valor do gasto.';
    const cardId = r.method === 'cartao' ? fd.get('cardId') : '';
    if (r.method === 'cartao' && !cardId) return 'Cadastre um cartão primeiro ou escolha outra forma de pagamento.';
    const data = { amount: r.total, desc: fd.get('desc').trim(), date: r.date || today, method: r.method, cardId, installments: r.n, startAt: r.startAt, category: fd.get('category'), recurring: r.recurring };
    const newId = isNew ? uid() : e.id;
    if (isNew) state.expenses.push({ id: newId, created: Date.now(), ...data });
    else Object.assign(state.expenses.find((x) => x.id === e.id), data);
    const single = r.method !== 'cartao' && !r.recurring && r.n === 1;
    const pk = `gasto:${newId}`;
    if (single) state.paid[pk] = form.elements.paidNow.checked ? (state.paid[pk] || Date.now()) : false;
    else delete state.paid[pk];
    persist();
    toast(isNew ? (r.recurring ? 'Despesa fixa salva' : 'Gasto lançado') : 'Gasto atualizado');
  }, { extra });
  let lastN = 0;
  let paidTouched = false;
  const sync = (ev) => {
    const f = form.elements;
    if (ev?.target?.name === 'paidNow') paidTouched = true;
    if (isNew && !paidTouched && f.date.value) f.paidNow.checked = f.date.value <= today;
    const nNow = f.recurring.checked ? 1 : +f.installments.value;
    if (nNow !== lastN) {
      const cur = Math.min(+f.startAt.value || e.startAt || 2, nNow);
      f.startAt.innerHTML = Array.from({ length: Math.max(0, nNow - 1) }, (_, i) => `<option value="${i + 2}" ${cur === i + 2 ? 'selected' : ''}>Parcela ${i + 2} de ${nNow}</option>`).join('');
      lastN = nNow;
    }
    const r = read();
    $('#card-part').hidden = r.method !== 'cartao';
    $('#inst-part').hidden = r.recurring;
    $('#rec-row').hidden = r.n > 1;
    $('#paid-row').hidden = r.method === 'cartao' || r.recurring || r.n > 1;
    $('#multi-part').hidden = r.n < 2;
    $('#start-part').hidden = !r.ongoing;
    $('#amount-label').textContent = r.n > 1 && f.amountMode.value === 'parcela' ? 'Valor de cada parcela' : r.n > 1 ? 'Valor total' : 'Valor';
    $('#date-label').textContent = r.ongoing ? (r.method === 'cartao' ? 'Data (uma data da fatura em que está a parcela atual)' : 'Data da parcela atual') : r.n > 1 && r.method !== 'cartao' ? 'Data da 1ª parcela' : 'Data';
    const per = r.total > 0 && r.n > 1 ? splitInstallments(r.total, r.n)[r.n - 1] : 0;
    const left = r.n - r.startAt + 1;
    let hint = '';
    if (r.method === 'cartao' && r.card && r.date) {
      const key = invoiceKey(r.card, r.date);
      hint = r.ongoing
        ? `A parcela ${r.startAt} de ${r.n} cai na fatura de ${monthName(key).split(' de ')[0]} (vence ${dayMonth(invoiceDates(r.card, key).due)}).`
        : `Cai na fatura de ${monthName(key).split(' de ')[0]}, que vence em ${dayMonth(invoiceDates(r.card, key).due)}.`;
      if (r.n > 1) hint += ` Última parcela na fatura de ${monthYearShort(addMonths(key, left - 1))}.`;
      if (r.total > 0) {
        const owed = r.n > 1 ? round2(per * left) : r.total;
        const free = cardUsage(state, r.card, today).available + (isNew ? 0 : e.method === 'cartao' && e.cardId === r.card.id ? e.amount : 0);
        if (owed > free) hint += ` Atenção: passa do limite livre (${money(free)}).`;
      }
    } else if (r.n > 1 && r.date) {
      hint = `Última parcela em ${monthYearShort(addMonths(ymOf(r.date), left - 1))}.`;
    }
    if (r.n > 1 && per > 0) hint = `${r.n}x de ${money(per)}${r.ongoing ? `, faltam ${left} (${money(per * left)})` : ` = ${money(r.total)}`}. ` + hint;
    $('#exp-hint').textContent = hint;
  };
  form.oninput = sync;
  sync();
}

// ---- renda ----
function incomeForm(r) {
  const isNew = !r;
  r ||= { name: '', amount: '', recurring: true, days: [5], split: false, date: today };
  const days = r.days || [r.day || 5];
  const kind = !r.recurring ? 'unica' : r.months ? 'temp' : 'mensal';
  const firstYm = r.startYm || ymOf(today);
  const body = `
    <div class="field">Nome<input name="name" maxlength="40" placeholder="Ex.: Salário, Vale, Freela" value="${esc(r.name)}" autofocus></div>
    <div class="field">Valor<input name="amount" inputmode="decimal" placeholder="R$ 0,00" value="${r.amount === '' ? '' : String(r.amount).replace('.', ',')}"></div>
    <div class="field">Recebe${chipGroup('kind', [['mensal', 'Todo mês'], ['temp', 'Por um tempo'], ['unica', 'Uma vez']], kind)}</div>
    <div id="inc-temp" class="inline">
      <div class="field">Primeiro mês<input type="month" name="startYm" value="${firstYm}"></div>
      <div class="field">Por quantos meses<input name="months" inputmode="numeric" placeholder="Ex.: 4" value="${r.months || ''}"></div>
    </div>
    <div id="inc-month">
      <div class="field">Dia(s) do mês em que recebe<input name="days" inputmode="numeric" placeholder="Ex.: 5 ou 5 e 20" value="${days.join(' e ')}"></div>
      <label class="check" id="split-row"><input type="checkbox" name="split" ${r.split ? 'checked' : ''}> O valor é dividido entre os dias (ex.: metade no dia 5, metade no dia 20)</label>
    </div>
    <div id="inc-once"><div class="field">Data<input type="date" name="date" value="${r.date || today}"></div></div>
    <p class="hint" id="inc-hint"></p>`;
  const extra = isNew ? '' : `<div class="btn-row">${r.recurring && (!r.endYm || (r.months && r.endYm >= ymOf(today))) ? `<button type="button" class="btn" data-act="stop-income" data-id="${r.id}">Parei de receber</button>` : ''}<button type="button" class="btn danger" data-act="del-income" data-id="${r.id}">Apagar</button></div>`;
  openSheet(isNew ? 'Nova renda' : 'Editar renda', body, (fd) => {
    const name = fd.get('name').trim();
    if (!name) return 'Dê um nome para a renda.';
    const amount = parseMoney(fd.get('amount'));
    if (!(amount > 0)) return 'Digite o valor.';
    const kindV = fd.get('kind');
    const recurring = kindV !== 'unica';
    const months = kindV === 'temp' ? parseInt(fd.get('months'), 10) : 0;
    if (kindV === 'temp' && !(months >= 1 && months <= 120)) return 'Diga por quantos meses vai receber (1 a 120).';
    const startYm = kindV === 'temp' ? (fd.get('startYm') || ymOf(today)) : undefined;
    const ds = [...new Set((fd.get('days').match(/\d+/g) || []).map(Number))].filter((d) => d >= 1 && d <= 31).sort((a, b) => a - b);
    if (recurring && !ds.length) return 'Diga o dia do mês em que recebe (1 a 31).';
    const data = recurring
      ? { name, amount, recurring, days: ds, split: fd.get('split') === 'on', date: undefined,
          ...(kindV === 'temp' ? { months, startYm, endYm: addMonths(startYm, months - 1) } : r.months ? { months: undefined, endYm: undefined, startYm: ymOf(today) } : {}) }
      : { name, amount, recurring, date: fd.get('date') || today, days: undefined };
    if (isNew) state.incomes.push({ id: uid(), startYm: ymOf(today), ...data, ...(kindV === 'temp' ? { startYm } : {}) });
    else Object.assign(state.incomes.find((x) => x.id === r.id), data);
    persist();
    toast(isNew ? 'Renda cadastrada' : 'Renda atualizada');
  }, { extra });
  const sync = () => {
    const k = form.elements.kind.value;
    const monthly = k !== 'unica';
    $('#inc-month').hidden = !monthly;
    $('#inc-once').hidden = monthly;
    $('#inc-temp').hidden = k !== 'temp';
    const ds = (form.elements.days.value.match(/\d+/g) || []).length;
    $('#split-row').hidden = ds < 2;
    const amount = parseMoney(form.elements.amount.value);
    let hint = monthly && ds > 1 && amount > 0 ? (form.elements.split.checked ? `Entra ${money(amount / ds)} em cada dia.` : `Entra ${money(amount)} em cada dia (${money(amount * ds)} no mês).`) : '';
    const n = parseInt(form.elements.months.value, 10);
    const st = form.elements.startYm.value;
    if (k === 'temp' && n >= 1 && st) {
      const perMonth = ds > 1 && !form.elements.split.checked ? amount * ds : amount;
      hint += `${hint ? ' ' : ''}Recebe por ${n} ${n === 1 ? 'mês' : 'meses'}: de ${monthYearShort(st)} a ${monthYearShort(addMonths(st, n - 1))}${amount > 0 ? `, ${money(perMonth * n)} no total` : ''}. Depois disso o app para de contar sozinho.`;
    }
    $('#inc-hint').textContent = hint;
  };
  form.oninput = sync;
  sync();
}

// ---- cartão ----
function cardForm(c, after) {
  const isNew = !c;
  c ||= { name: '', limit: '', closingDay: '', dueDay: '', color: CARD_COLORS[state.cards.length % CARD_COLORS.length] };
  const body = `
    <div class="field">Nome do cartão<input name="name" maxlength="30" placeholder="Ex.: Nubank, Itaú" value="${esc(c.name)}" autofocus></div>
    <div class="field">Limite total<input name="limit" inputmode="decimal" placeholder="R$ 0,00" value="${c.limit === '' ? '' : String(c.limit).replace('.', ',')}"></div>
    <div class="inline">
      <div class="field">Dia que fecha<input name="closingDay" inputmode="numeric" placeholder="Ex.: 15" value="${c.closingDay}"></div>
      <div class="field">Dia que vence<input name="dueDay" inputmode="numeric" placeholder="Ex.: 22" value="${c.dueDay}"></div>
    </div>
    <p class="muted small">Veja as datas no app do banco. Compras feitas a partir do dia do fechamento vão para a fatura seguinte.</p>
    <div class="field">Cor<div class="swatches">${CARD_COLORS.map((col, i) => `<input type="radio" name="color" id="col${i}" value="${col}" ${col === c.color ? 'checked' : ''}><label for="col${i}" style="--c:${col}" aria-label="Cor ${i + 1}"></label>`).join('')}</div></div>`;
  const extra = isNew ? '' : `<div class="btn-row"><button type="button" class="btn danger" data-act="del-card" data-id="${c.id}">Apagar cartão</button></div>`;
  openSheet(isNew ? 'Novo cartão' : 'Editar cartão', body, (fd) => {
    const name = fd.get('name').trim();
    if (!name) return 'Dê um nome para o cartão.';
    const limit = parseMoney(fd.get('limit'));
    if (!(limit >= 0)) return 'Digite o limite do cartão.';
    const closingDay = +fd.get('closingDay'), dueDay = +fd.get('dueDay');
    if (!(closingDay >= 1 && closingDay <= 31)) return 'O dia do fechamento vai de 1 a 31.';
    if (!(dueDay >= 1 && dueDay <= 31)) return 'O dia do vencimento vai de 1 a 31.';
    if (closingDay === dueDay) return 'O fechamento e o vencimento não podem ser no mesmo dia.';
    const data = { name, limit, closingDay, dueDay, color: fd.get('color') || CARD_COLORS[0] };
    if (isNew) state.cards.push({ id: uid(), ...data });
    else Object.assign(state.cards.find((x) => x.id === c.id), data);
    persist();
    toast(isNew ? 'Cartão cadastrado' : 'Cartão atualizado');
    if (after) setTimeout(after, 50);
  }, { extra });
  form.oninput = null;
}

// ---- detalhes do cartão (faturas) ----
function cardDetail(id, key) {
  const c = state.cards.find((x) => x.id === id);
  if (!c) return;
  key ||= (() => { const prev = invoice(state, c, addMonths(currentKey(c, today), -1), today); return !prev.paid && prev.total > 0 ? prev.key : currentKey(c, today); })();
  const inv = invoice(state, c, key, today);
  const u = cardUsage(state, c, today);
  const body = `
    <div style="--c:${c.color}"><div class="meter ${u.pct >= 0.8 ? 'hot' : ''}"><i style="width:${Math.min(100, u.pct * 100)}%"></i></div>
    <div class="row"><span class="muted">Usado ${money(u.used)} de ${money(c.limit)}</span><span>Livre <b>${money(u.available)}</b></span></div></div>
    <div class="top" style="margin:16px 0 4px"><div class="month">
      <button type="button" class="icon-btn" data-act="inv-nav" data-id="${id}" data-key="${addMonths(key, -1)}" aria-label="Fatura anterior">${icon('left')}</button>
      <span>Fatura de ${monthName(key)}</span>
      <button type="button" class="icon-btn" data-act="inv-nav" data-id="${id}" data-key="${addMonths(key, 1)}" aria-label="Próxima fatura">${icon('right')}</button></div></div>
    <div class="card" style="background:var(--surface);border:0">
      <div class="row"><span class="pill ${inv.status}">${cap(inv.status)}</span><b style="font-size:22px">${money(inv.total)}</b></div>
      <div class="row muted small" style="margin-top:8px"><span>Fecha ${dayMonth(inv.closing)}</span><span>Vence ${dayMonth(inv.due)}</span></div>
    </div>
    <div class="list" style="margin-top:8px">${inv.items.length ? inv.items.map((it) => {
      const cat = catById(it.expense.category);
      return `<button type="button" class="item" data-act="edit-expense" data-id="${it.expense.id}"><span class="ic" style="background:${cat.color}22">${cat.icon}</span>
        <div class="mid"><b>${esc(it.expense.desc || cat.name)}</b><span>${dayMonth(it.date)}${it.n > 1 ? ` · parcela ${it.k} de ${it.n}` : ''}${it.expense.recurring ? ' · todo mês' : ''}</span></div>
        <div class="val">${money(it.amount)}</div></button>`;
    }).join('') : '<p class="muted small" style="padding:14px 0;text-align:center">Nenhuma compra nesta fatura.</p>'}</div>`;
  const extra = `<div class="btn-row">
      ${inv.total > 0 ? (state.paid[`${id}:${key}`] ? `<button type="button" class="btn" data-act="unpay" data-card="${id}" data-key="${key}">Desmarcar pagamento</button>` : inv.paid ? '' : `<button type="button" class="btn primary" data-act="pay" data-card="${id}" data-key="${key}">Marcar como paga</button>`) : ''}
      <button type="button" class="btn" data-act="edit-card" data-id="${id}">Editar cartão</button></div>`;
  openSheet(esc(c.name), body, null, { extra });
}

// ---------- ações ----------
function confirmBox(msg) { return window.confirm(msg); }
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act],[data-view]');
  if (!el || el.dataset.pick) return;
  if (el.dataset.view && !el.dataset.act) { closeSheet(); go(el.dataset.view); return; }
  const a = el.dataset.act;
  const id = el.dataset.id;
  switch (a) {
    case 'month': ym = addMonths(ym, +el.dataset.d); render(); animateView(+el.dataset.d < 0 ? 'enter-l' : 'enter-r'); break;
    case 'filter': filter = el.dataset.f; render(); break;
    case 'close': closeSheet(); break;
    case 'new-expense': closeSheet(); expenseForm(); break;
    case 'new-fixed': closeSheet(); expenseForm(null, { recurring: true, method: 'pix', category: 'casa' }); break;
    case 'add-menu': addMenu(); break;
    case 'ptab': profTab = el.dataset.t; render(); animateView('enter'); break;
    case 'new-goal': closeSheet(); goalForm(); break;
    case 'new-reserve': {
      const cap = savingCapacity(state, today);
      profTab = 'metas'; render();
      goalForm(null, { name: 'Reserva de emergência', emoji: '🛟', target: round2(Math.max(cap.out, 0) * 6) || '' });
      break;
    }
    case 'edit-goal': goalForm((state.goals || []).find((x) => x.id === id)); break;
    case 'goal-deposit': goalDeposit((state.goals || []).find((x) => x.id === id)); break;
    case 'del-goal':
      if (confirmBox('Apagar esta meta?')) { state.goals = (state.goals || []).filter((x) => x.id !== id); persist(); closeSheet(); render(); toast('Meta apagada'); }
      break;
    case 'theme': state.settings.theme = el.dataset.t; applyTheme(); persist(); render(); break;
    case 'fix-pay': {
      const k = fixKey(id, ymOf(today));
      const x = state.expenses.find((y) => y.id === id);
      if (state.paid[k]) { delete state.paid[k]; toast('Pagamento desmarcado'); } else { state.paid[k] = Date.now(); toast(`✓ ${x.desc || 'Conta'} paga`); }
      persist(); if (sheet.open) closeSheet(); render();
      break;
    }
    case 'edit-expense': expenseForm(state.expenses.find((x) => x.id === id)); break;
    case 'pay-item': {
      const k = el.dataset.key;
      const wasPaid = el.dataset.paid === '1';
      state.paid[k] = wasPaid ? false : Date.now();
      persist();
      toast(wasPaid ? 'Marcado como a pagar' : '✓ Marcado como pago');
      if (sheet.open && !form.elements.method) { const al = alerts(state, today); openSheet('Avisos', al.length ? al.map(alertHtml).join('') : '<p class="muted" style="padding:16px 0;text-align:center">Tudo em dia. Nenhum aviso agora.</p>', null); }
      render();
      break;
    }
    case 'inv-toggle': {
      const c = state.cards.find((x) => x.id === el.dataset.card);
      const key = el.dataset.key;
      const inv = invoice(state, c, key, today);
      const k = `${c.id}:${key}`;
      if (inv.paid && !state.paid[k]) { toast('Essa fatura venceu antes de você começar a usar o app e já conta como paga.'); break; }
      if (state.paid[k]) { delete state.paid[k]; toast(`Fatura ${c.name} de ${monthName(key).split(' de ')[0]} voltou a ficar em aberto`); }
      else { state.paid[k] = Date.now(); toast(`✓ Fatura ${c.name} de ${monthName(key).split(' de ')[0]} paga (${money(inv.total)})`, 3400); }
      persist(); render();
      break;
    }
    case 'new-income': closeSheet(); incomeForm(); break;
    case 'edit-income': incomeForm(state.incomes.find((x) => x.id === id)); break;
    case 'new-card': {
      const wasExpense = sheet.open && !!form.elements.method;
      closeSheet();
      cardForm(null, wasExpense ? () => expenseForm() : null);
      break;
    }
    case 'edit-card': cardForm(state.cards.find((x) => x.id === id)); break;
    case 'open-card': cardDetail(id); break;
    case 'inv-nav': cardDetail(id, el.dataset.key); break;
    case 'pay':
    case 'unpay': {
      const k = `${el.dataset.card}:${el.dataset.key}`;
      if (a === 'pay') state.paid[k] = Date.now(); else delete state.paid[k];
      persist();
      toast(a === 'pay' ? 'Fatura marcada como paga' : 'Pagamento desmarcado');
      if (sheet.open) cardDetail(el.dataset.card, el.dataset.key);
      render();
      break;
    }
    case 'del-expense':
      if (confirmBox('Apagar este gasto?' + (state.expenses.find((x) => x.id === id)?.recurring ? ' Ele some de todos os meses. Para manter o histórico, use "Parar de repetir".' : ''))) {
        state.expenses = state.expenses.filter((x) => x.id !== id);
        for (const k of Object.keys(state.paid)) if (k.split(':')[1] === id && /^(gasto|parc|fixa):/.test(k)) delete state.paid[k];
        persist(); closeSheet(); render(); toast('Gasto apagado');
      }
      break;
    case 'stop-expense': {
      const x = state.expenses.find((y) => y.id === id);
      x.endYm = ymOf(today); persist(); closeSheet(); render(); toast('Não repete mais a partir do mês que vem');
      break;
    }
    case 'del-income':
      if (confirmBox('Apagar esta renda de todos os meses? Se você só parou de receber, use "Parei de receber".')) {
        state.incomes = state.incomes.filter((x) => x.id !== id); persist(); closeSheet(); render(); toast('Renda apagada');
      }
      break;
    case 'stop-income': {
      const r = state.incomes.find((y) => y.id === id);
      r.endYm = ymOf(today); persist(); closeSheet(); render(); toast('Renda encerrada a partir do mês que vem');
      break;
    }
    case 'del-card': {
      const n = state.expenses.filter((x) => x.cardId === id).length;
      if (confirmBox(`Apagar este cartão${n ? ` e as ${n} compras feitas nele` : ''}? Isso não tem volta.`)) {
        state.cards = state.cards.filter((x) => x.id !== id);
        state.expenses = state.expenses.filter((x) => x.cardId !== id);
        for (const k of Object.keys(state.paid)) if (k.startsWith(id + ':')) delete state.paid[k];
        persist(); closeSheet(); render(); toast('Cartão apagado');
      }
      break;
    }
    case 'plans': {
      const all = installmentPlans(state, today);
      const on = all.filter((p) => !p.finished), off = all.filter((p) => p.finished).slice(-10).reverse();
      openSheet('Parcelas', (on.length ? on.map(planHtml).join('') : '<p class="muted" style="padding:16px 0;text-align:center">Nenhuma parcela em andamento.</p>') + (off.length ? '<h2>Já quitadas</h2>' + off.map(planHtml).join('') : ''), null);
      break;
    }
    case 'alerts': {
      const al = alerts(state, today);
      openSheet('Avisos', al.length ? al.map(alertHtml).join('') : '<p class="muted" style="padding:16px 0;text-align:center">Tudo em dia. Nenhum aviso agora.</p>', null);
      break;
    }
    case 'export': exportBackup(); break;
    case 'import': $('#import-file').click(); break;
    case 'reset':
      if (confirmBox('Apagar TODOS os dados do Meu Bolso neste aparelho? Faça uma cópia antes se quiser guardar. Isso não tem volta.')) {
        state = fresh(); persist(); go('inicio'); toast('Dados apagados');
      }
      break;
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'opt-notify') {
    if (e.target.checked) {
      const p = await Notification.requestPermission().catch(() => 'denied');
      if (p !== 'granted') { e.target.checked = false; toast('O celular não deu permissão para notificações.'); return; }
      state.settings.notify = true; state.settings.lastNotified = ''; persist();
      toast('Lembretes ligados');
      checkNotify();
    } else { state.settings.notify = false; persist(); }
  }
  if (e.target.id === 'import-file') {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const obj = JSON.parse(await file.text());
      const err = validateBackup(obj);
      if (err) { toast(err, 4000); return; }
      if (!confirmBox(`Trocar os dados atuais pela cópia de ${new Date(obj.date).toLocaleDateString('pt-BR')}? Os dados de agora serão substituídos.`)) return;
      state = { ...fresh(), ...obj.data, settings: { ...fresh().settings, ...(obj.data.settings || {}) } };
      persist(); go('inicio'); toast('Cópia restaurada');
    } catch { toast('Não foi possível ler esse arquivo.', 4000); }
  }
});

function exportBackup() {
  const blob = new Blob([JSON.stringify({ app: 'meubolso', v: 1, date: Date.now(), data: state }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `meu-bolso-${today}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Cópia salva');
}

// ---------- lembretes e atualização automática ----------
async function checkNotify() {
  if (!state.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  if (state.settings.lastNotified === today) return;
  const al = alerts(state, today);
  if (!al.length) return;
  state.settings.lastNotified = today;
  persist();
  const body = al.slice(0, 3).map((a) => a.text).join('\n');
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg) await reg.showNotification('Meu Bolso', { body, icon: 'icon-192.png', tag: 'meubolso-' + today });
    else new Notification('Meu Bolso', { body, icon: 'icon-192.png' });
  } catch {}
}

// Ao voltar para o app ou virar o dia, refaz as contas.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const before = today;
  if (todayStr() !== before && ym === ymOf(before)) ym = ymOf(todayStr());
  if (!sheet.open) render();
  checkNotify();
});
setInterval(() => { if (todayStr() !== today && !sheet.open) { if (ym === ymOf(today)) ym = ymOf(todayStr()); render(); checkNotify(); } }, 60000);
// Outra aba alterou os dados.
window.addEventListener('storage', (e) => { if (e.key === 'meubolso.v1') { state = load(); if (!sheet.open) render(); } });

// ---------- início ----------
render();
checkNotify();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.__meubolso = { get state() { return state; }, render };
