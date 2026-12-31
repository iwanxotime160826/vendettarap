/**
 * Vendetta Rap Papua — Admin Box Office Dashboard
 * Manage orders, confirm payments, live QR/code check-in, edit ticket tiers & export CSV.
 */
(function (global) {
  'use strict';

  const D = global.VendettaData;
  const App = () => global.VendettaApp;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  let isAuthenticated = false;
  let activeTab = 'overview';
  let searchQuery = '';
  let statusFilter = 'all';
  let tierFilter = 'all';

  function openAdmin() {
    const overlay = $('#adminOverlay');
    if (!overlay) return;
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (isAuthenticated) {
      $('#adminLoginScreen').style.display = 'none';
      $('#adminShell').style.display = 'flex';
      renderTab();
    } else {
      $('#adminLoginScreen').style.display = 'flex';
      $('#adminShell').style.display = 'none';
      $('#adminPinInput').value = '';
      $('#adminLoginError').textContent = '';
    }
  }

  function closeAdmin() {
    const overlay = $('#adminOverlay');
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    if (!$('.modal-backdrop.open')) document.body.style.overflow = '';
  }

  function esc(str) {
    return App()?.escapeHTML(str) ?? String(str || '');
  }

  function computeMetrics() {
    const orders = D.loadOrders();
    const tiers = D.loadTiers();
    const validPaid = orders.filter((o) => o.status === 'paid' || o.status === 'checked_in');
    const pending = orders.filter((o) => o.status === 'pending');
    const checkedIn = orders.filter((o) => o.status === 'checked_in');

    const totalRevenue = validPaid.reduce((acc, o) => acc + Number(o.total || 0), 0);
    const totalOrdersQty = validPaid.reduce((acc, o) => acc + Number(o.qty || 0), 0);
    const totalCapacity = tiers.reduce((acc, t) => acc + Number(t.quota || 0), 0);
    const totalSoldAll = tiers.reduce((acc, t) => acc + Number(t.sold || 0), 0);

    return {
      orders,
      tiers,
      totalRevenue,
      totalOrdersQty,
      pendingCount: pending.length,
      checkedInCount: checkedIn.length,
      totalCapacity,
      totalSoldAll,
      remainingAll: Math.max(0, totalCapacity - totalSoldAll)
    };
  }

  function renderTab() {
    $$('#adminTabs .admin-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.tab === activeTab);
    });
    const root = $('#adminContent');
    if (!root) return;

    if (activeTab === 'overview') renderOverview(root);
    else if (activeTab === 'orders') renderOrders(root);
    else if (activeTab === 'tiers') renderTiers(root);
    else if (activeTab === 'checkin') renderCheckIn(root);
  }

  // ---------- TAB 1: OVERVIEW ----------
  function renderOverview(root) {
    const m = computeMetrics();
    const maxSold = Math.max(1, ...m.tiers.map((t) => t.quota));

    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-lbl">Pendapatan Tercatat (Order)</div>
          <div class="kpi-val" style="color:var(--red-bright);">${D.formatIDR(m.totalRevenue)}</div>
          <div class="kpi-sub">Dari ${m.totalOrdersQty} tiket lunas di daftar pesanan</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">Total Tiket Terjual</div>
          <div class="kpi-val">${m.totalSoldAll} / ${m.totalCapacity}</div>
          <div class="kpi-sub">Sisa kuota venue: ${m.remainingAll} tiket</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">Menunggu Konfirmasi</div>
          <div class="kpi-val">${m.pendingCount}</div>
          <div class="kpi-sub">Pesanan berstatus pending</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-lbl">Sudah Check-In</div>
          <div class="kpi-val">${m.checkedInCount}</div>
          <div class="kpi-sub">Scan valid di gate PRPP Hall A</div>
        </div>
      </div>

      <div class="admin-panel">
        <div class="admin-toolbar">
          <h3 class="display" style="font-size:1.65rem;margin:0;">Distribusi Penjualan per Kategori</h3>
          <button type="button" class="btn btn-outline btn-sm" id="goToOrdersBtn">Kelola Semua Pesanan →</button>
        </div>
        <div class="tier-bar-chart">
          ${m.tiers.map((t) => {
            const pct = Math.min(100, Math.round((t.sold / Math.max(1, t.quota)) * 100));
            return `
              <div class="bar-row">
                <div>
                  <strong class="display" style="font-size:1.35rem;letter-spacing:0.04em;">${esc(t.name)}</strong>
                  <div class="mono" style="font-size:0.68rem;color:var(--text-muted);">${D.formatIDR(t.price)}</div>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${Math.max(2, pct)}%"></div>
                </div>
                <div class="mono" style="font-size:0.78rem;text-align:right;">
                  <strong>${t.sold}</strong> / ${t.quota} (${pct}%)
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="mono" style="font-size:0.68rem;color:var(--text-muted);margin-top:16px;">
          Estimasi Gross Revenue Seluruh Tiket Terjual: <strong style="color:#fff;">${D.formatIDR(m.tiers.reduce((s, t) => s + t.sold * t.price, 0))}</strong>
        </div>
      </div>

      <div class="admin-panel">
        <h3 class="display" style="font-size:1.65rem;margin:0 0 14px;">Pesanan Terbaru</h3>
        ${buildOrdersTableHTML(m.orders.slice(0, 5))}
      </div>
    `;

    $('#goToOrdersBtn')?.addEventListener('click', () => {
      activeTab = 'orders';
      renderTab();
    });
    bindOrderTableActions(root);
  }

  // ---------- TAB 2: ORDERS ----------
  function renderOrders(root) {
    const orders = D.loadOrders().filter((o) => {
      const q = searchQuery.toLowerCase();
      const matchQ = !q || o.code.toLowerCase().includes(q) || o.name.toLowerCase().includes(q) || o.email.toLowerCase().includes(q) || o.phone.includes(q);
      const matchS = statusFilter === 'all' || o.status === statusFilter;
      const matchT = tierFilter === 'all' || o.tierId === tierFilter;
      return matchQ && matchS && matchT;
    });

    root.innerHTML = `
      <div class="admin-panel">
        <div class="admin-toolbar">
          <div class="admin-filters">
            <input type="text" id="adminSearchInput" class="form-control" style="width:240px;padding:9px 12px;" placeholder="Cari kode / nama / email..." value="${esc(searchQuery)}">
            <select id="adminStatusFilter" class="form-control" style="width:170px;padding:9px 12px;">
              <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>Semua Status</option>
              <option value="paid" ${statusFilter === 'paid' ? 'selected' : ''}>Lunas</option>
              <option value="pending" ${statusFilter === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="checked_in" ${statusFilter === 'checked_in' ? 'selected' : ''}>Check-In</option>
              <option value="cancelled" ${statusFilter === 'cancelled' ? 'selected' : ''}>Dibatalkan</option>
            </select>
            <select id="adminTierFilter" class="form-control" style="width:155px;padding:9px 12px;">
              <option value="all" ${tierFilter === 'all' ? 'selected' : ''}>Semua Tiket</option>
              <option value="regular" ${tierFilter === 'regular' ? 'selected' : ''}>Regular</option>
              <option value="vip" ${tierFilter === 'vip' ? 'selected' : ''}>VIP</option>
              <option value="backstage" ${tierFilter === 'backstage' ? 'selected' : ''}>Backstage</option>
            </select>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="exportCsvBtn">EXPORT CSV (${orders.length})</button>
        </div>

        ${orders.length ? buildOrdersTableHTML(orders) : `<div style="padding:36px;text-align:center;color:var(--text-muted);">Tidak ada pesanan yang cocok dengan filter saat ini.</div>`}
      </div>
    `;

    $('#adminSearchInput')?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart || 0;
      searchQuery = e.target.value;
      renderOrders(root);
      const inp = $('#adminSearchInput');
      if (inp) {
        inp.focus();
        try { inp.setSelectionRange(pos, pos); } catch (_) {}
      }
    });
    $('#adminStatusFilter')?.addEventListener('change', (e) => {
      statusFilter = e.target.value;
      renderOrders(root);
    });
    $('#adminTierFilter')?.addEventListener('change', (e) => {
      tierFilter = e.target.value;
      renderOrders(root);
    });
    $('#exportCsvBtn')?.addEventListener('click', () => exportCSV(orders));
    bindOrderTableActions(root);
  }

  function buildOrdersTableHTML(orders) {
    return `
      <div class="table-scroll">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Pembeli</th>
              <th>Kategori</th>
              <th>Total</th>
              <th>Metode</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${orders.map((o) => `
              <tr>
                <td><strong class="mono" style="color:var(--red-bright);font-size:0.8rem;">${esc(o.code)}</strong></td>
                <td>
                  <div style="font-weight:700;color:#fff;">${esc(o.name)}</div>
                  <div class="mono" style="font-size:0.68rem;color:var(--text-muted);">${esc(o.phone)} • ${esc(o.email)}</div>
                </td>
                <td><strong>${esc(o.tierName)}</strong> × ${o.qty}</td>
                <td class="mono">${D.formatIDR(o.total)}</td>
                <td style="font-size:0.82rem;color:var(--text-secondary);">${esc(o.paymentMethod)}</td>
                <td><span class="eticket-status status-${o.status}">${App()?.statusLabel(o.status) || o.status}</span></td>
                <td>
                  <div class="table-actions">
                    <button type="button" class="mini-btn" data-act="view" data-code="${o.code}">Tiket</button>
                    ${o.status === 'pending' ? `<button type="button" class="mini-btn ok" data-act="pay" data-code="${o.code}">Konfirmasi</button>` : ''}
                    ${o.status === 'paid' ? `<button type="button" class="mini-btn ok" data-act="checkin" data-code="${o.code}">Check-In</button>` : ''}
                    ${o.status !== 'cancelled' ? `<button type="button" class="mini-btn danger" data-act="cancel" data-code="${o.code}">Batal</button>` : ''}
                    <button type="button" class="mini-btn danger" data-act="delete" data-code="${o.code}">Hapus</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function bindOrderTableActions(root) {
    $$('[data-act]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        const { act, code } = btn.dataset;
        const orders = D.loadOrders();
        const idx = orders.findIndex((o) => o.code === code);
        if (idx === -1) return;
        const order = orders[idx];

        if (act === 'view') {
          App()?.showETicket(order, false);
          return;
        }
        if (act === 'pay') {
          order.status = 'paid';
          const tiers = D.loadTiers();
          const t = tiers.find((x) => x.id === order.tierId);
          if (t) {
            t.sold = Math.min(t.quota, t.sold + order.qty);
            D.saveTiers(tiers);
          }
          D.saveOrders(orders);
          App()?.refreshTickets();
          App()?.toast(`Pesanan ${code} dikonfirmasi LUNAS.`, 'success');
        } else if (act === 'checkin') {
          order.status = 'checked_in';
          order.checkedIn = true;
          D.saveOrders(orders);
          App()?.toast(`${order.name} (${code}) berhasil CHECK-IN!`, 'success');
        } else if (act === 'cancel') {
          if (order.status === 'paid' || order.status === 'checked_in') {
            const tiers = D.loadTiers();
            const t = tiers.find((x) => x.id === order.tierId);
            if (t) {
              t.sold = Math.max(0, t.sold - order.qty);
              D.saveTiers(tiers);
            }
          }
          order.status = 'cancelled';
          D.saveOrders(orders);
          App()?.refreshTickets();
          App()?.toast(`Pesanan ${code} dibatalkan.`);
        } else if (act === 'delete') {
          orders.splice(idx, 1);
          D.saveOrders(orders);
          App()?.toast(`Pesanan ${code} dihapus.`);
        }
        renderTab();
      });
    });
  }

  function exportCSV(orders) {
    const header = ['Kode Booking', 'Nama', 'WhatsApp', 'Email', 'Kategori', 'Qty', 'Total', 'Metode', 'Status', 'Waktu'];
    const rows = orders.map((o) => [
      o.code, o.name, o.phone, o.email, o.tierName, o.qty, o.total, o.paymentMethod, o.status, o.createdAt
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vendetta-orders-semarang-2027.csv';
    a.click();
    URL.revokeObjectURL(url);
    App()?.toast('File CSV berhasil diunduh!', 'success');
  }

  // ---------- TAB 3: TIERS EDITOR ----------
  function renderTiers(root) {
    const tiers = D.loadTiers();
    root.innerHTML = `
      <div class="admin-panel">
        <div class="admin-toolbar">
          <div>
            <h3 class="display" style="font-size:1.75rem;margin:0;">Manajemen Kuota &amp; Harga Tiket</h3>
            <p style="margin:4px 0 0;font-size:0.86rem;color:var(--text-secondary);">Perubahan yang disimpan langsung diterapkan ke landing page &amp; form pembelian.</p>
          </div>
        </div>
        <div class="tier-editor-grid">
          ${tiers.map((t) => `
            <div style="background:#0a0a0d;border:1px solid ${t.featured ? 'var(--red)' : 'var(--border-strong)'};border-radius:8px;padding:20px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
                <h4 class="display" style="font-size:1.9rem;margin:0;">${esc(t.name)}</h4>
                <span class="mono" style="font-size:0.68rem;color:var(--text-muted);">Sisa: ${Math.max(0, t.quota - t.sold)}</span>
              </div>
              <div class="form-group" style="margin-bottom:12px;">
                <label class="form-label">Harga (Rp)</label>
                <input type="number" class="form-control" id="tierPrice-${t.id}" value="${t.price}" min="0" step="5000">
              </div>
              <div class="form-group" style="margin-bottom:12px;">
                <label class="form-label">Total Kuota Venue</label>
                <input type="number" class="form-control" id="tierQuota-${t.id}" value="${t.quota}" min="0">
              </div>
              <div class="form-group" style="margin-bottom:16px;">
                <label class="form-label">Terjual</label>
                <input type="number" class="form-control" id="tierSold-${t.id}" value="${t.sold}" min="0">
              </div>
              <label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;margin-bottom:16px;cursor:pointer;">
                <input type="checkbox" id="tierActive-${t.id}" ${t.active ? 'checked' : ''}>
                <span>Penjualan aktif</span>
              </label>
              <button type="button" class="btn btn-primary btn-sm btn-block" data-save-tier="${t.id}">SIMPAN ${esc(t.name)}</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    $$('[data-save-tier]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.saveTier;
        const tiersList = D.loadTiers();
        const t = tiersList.find((x) => x.id === id);
        if (!t) return;
        t.price = Math.max(0, parseInt($(`#tierPrice-${id}`).value, 10) || 0);
        t.quota = Math.max(0, parseInt($(`#tierQuota-${id}`).value, 10) || 0);
        t.sold = Math.min(t.quota, Math.max(0, parseInt($(`#tierSold-${id}`).value, 10) || 0));
        t.active = $(`#tierActive-${id}`).checked;
        D.saveTiers(tiersList);
        App()?.refreshTickets();
        App()?.toast(`Kategori ${t.name} diperbarui!`, 'success');
        renderTiers(root);
      });
    });
  }

  // ---------- TAB 4: GATE CHECK-IN ----------
  function renderCheckIn(root) {
    root.innerHTML = `
      <div class="admin-panel" style="max-width:680px;margin:0 auto;">
        <span class="eyebrow">PRPP Hall A Gate</span>
        <h3 class="display" style="font-size:2.1rem;margin:0 0 8px;">Validasi Check-In E-Ticket</h3>
        <p style="color:var(--text-secondary);font-size:0.9rem;margin:0 0 20px;">
          Masukkan kode booking dari hasil scan QR Code penonton (contoh: <strong class="mono">VND-SMG-8421</strong>).
        </p>
        <form id="checkInForm" style="display:flex;gap:10px;margin-bottom:20px;">
          <input type="text" id="checkInCodeInput" class="form-control mono" placeholder="VND-SMG-XXXX" style="text-transform:uppercase;letter-spacing:0.1em;" required>
          <button type="submit" class="btn btn-primary">VALIDASI</button>
        </form>
        <div id="checkInResult"></div>
      </div>
    `;

    $('#checkInForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = $('#checkInCodeInput').value.trim().toUpperCase();
      const res = $('#checkInResult');
      const orders = D.loadOrders();
      const o = orders.find((x) => x.code.toUpperCase() === code);

      if (!o) {
        res.innerHTML = `<div style="padding:18px;border:1px solid #ef4444;background:rgba(239,68,68,0.12);border-radius:8px;color:#fca5a5;"><strong>TIDAK VALID</strong> — Kode booking <code>${esc(code)}</code> tidak ditemukan.</div>`;
        return;
      }

      if (o.status === 'cancelled') {
        res.innerHTML = `<div style="padding:18px;border:1px solid #ef4444;background:rgba(239,68,68,0.12);border-radius:8px;color:#fca5a5;"><strong>TIKET DIBATALKAN</strong> — ${esc(o.name)} (${esc(o.code)}) tidak diizinkan masuk.</div>`;
        return;
      }

      if (o.status === 'pending') {
        res.innerHTML = `<div style="padding:18px;border:1px solid #f59e0b;background:rgba(245,158,11,0.12);border-radius:8px;color:#fde68a;"><strong>BELUM LUNAS</strong> — ${esc(o.name)} (${o.qty}x ${o.tierName}) masih menunggu pembayaran.</div>`;
        return;
      }

      if (o.status === 'checked_in') {
        res.innerHTML = `<div style="padding:18px;border:1px solid #38bdf8;background:rgba(56,189,248,0.12);border-radius:8px;color:#bae6fd;"><strong>SUDAH DIPAKAI</strong> — Tiket ${esc(o.code)} a.n. <strong>${esc(o.name)}</strong> (${o.qty}x ${o.tierName}) sudah check-in sebelumnya!</div>`;
        return;
      }

      res.innerHTML = `
        <div style="padding:20px;border:1px solid #22c55e;background:rgba(34,197,94,0.12);border-radius:8px;">
          <div class="mono" style="font-size:0.72rem;color:#4ade80;letter-spacing:0.12em;">TIKET VALID — SIAP MASUK</div>
          <div class="display" style="font-size:2rem;color:#fff;margin:4px 0;">${esc(o.name)}</div>
          <div style="font-size:0.9rem;color:#e5e7eb;margin-bottom:16px;">${esc(o.code)} • <strong>${o.qty}× ${esc(o.tierName)}</strong> • ${esc(o.paymentMethod)}</div>
          <button type="button" class="btn btn-primary" id="confirmCheckInBtn">TANDAI CHECK-IN SEKARANG</button>
        </div>
      `;

      $('#confirmCheckInBtn')?.addEventListener('click', () => {
        o.status = 'checked_in';
        o.checkedIn = true;
        D.saveOrders(orders);
        App()?.toast(`Check-in sukses: ${o.name} (${o.code})`, 'success');
        $('#checkInCodeInput').value = '';
        res.innerHTML = `<div style="padding:18px;border:1px solid #22c55e;background:rgba(34,197,94,0.18);border-radius:8px;color:#bbf7d0;"><strong>CHECK-IN BERHASIL!</strong> Silakan arahkan ${esc(o.name)} ke jalur ${esc(o.tierName)}.</div>`;
      });
    });
  }

  function init() {
    ['#openAdminBtn', '#footerAdminBtn'].forEach((sel) => {
      $(sel)?.addEventListener('click', openAdmin);
    });
    $('#closeAdminLoginBtn')?.addEventListener('click', closeAdmin);
    $('#adminLogoutBtn')?.addEventListener('click', closeAdmin);

    $('#adminLoginForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const pin = $('#adminPinInput').value.trim();
      if (pin === D.getAdminPin()) {
        isAuthenticated = true;
        $('#adminLoginScreen').style.display = 'none';
        $('#adminShell').style.display = 'flex';
        renderTab();
        App()?.toast('Selamat datang di Admin Box Office!', 'success');
      } else {
        $('#adminLoginError').textContent = 'Passcode salah. Gunakan vendetta2027 untuk mode demo.';
      }
    });

    $('#adminQuickFillBtn')?.addEventListener('click', () => {
      $('#adminPinInput').value = D.getAdminPin();
      $('#adminLoginForm').dispatchEvent(new Event('submit', { cancelable: true }));
    });

    $$('#adminTabs .admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeTab = tab.dataset.tab;
        renderTab();
      });
    });

    $('#adminResetDemoBtn')?.addEventListener('click', () => {
      D.resetDemo();
      App()?.refreshTickets();
      renderTab();
      App()?.toast('Data demo berhasil di-reset ke awal.', 'success');
    });
  }

  global.VendettaAdmin = { open: openAdmin, close: closeAdmin };
  document.addEventListener('DOMContentLoaded', init);
})(window);
