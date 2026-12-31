/**
 * Vendetta Rap Papua — Main Frontend Interaction & Booking/Payment/E-Ticket Engine
 */
(function (global) {
  'use strict';

  const D = global.VendettaData;
  const QR = global.VendettaQR;

  let selectedTierId = 'vip';
  let activePendingOrder = null;
  let selectedPaymentId = 'qris';
  let selectedEwallet = 'GoPay';
  let paymentTimerInterval = null;
  let paymentSecondsLeft = 15 * 60;

  // ---------- Helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function toast(message, type = 'info') {
    const stack = $('#toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:${type === 'success' ? '#22c55e' : '#ff172f'};flex-shrink:0;"></span><span>${message}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(20px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function openModal(id) {
    const el = $('#' + id);
    if (!el) return;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    const el = $('#' + id);
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
    if (!$('.modal-backdrop.open') && !$('#adminOverlay.open')) {
      document.body.style.overflow = '';
    }
    if (id === 'paymentModal' && paymentTimerInterval) {
      clearInterval(paymentTimerInterval);
      paymentTimerInterval = null;
    }
  }

  function statusLabel(status) {
    const map = {
      paid: 'LUNAS',
      pending: 'MENUNGGU BAYAR',
      checked_in: 'SUDAH CHECK-IN',
      cancelled: 'DIBATALKAN'
    };
    return map[status] || status.toUpperCase();
  }

  // ---------- 1. Navbar, Smooth Scroll & Reveal ----------
  function initNavigation() {
    const navbar = $('#navbar');
    const drawer = $('#mobileDrawer');
    const sections = $$('main section[id]');
    const navLinks = $$('.nav-links a');

    const onScroll = () => {
      if (window.scrollY > 36) navbar.classList.add('scrolled');
      else navbar.classList.remove('scrolled');

      let current = 'home';
      for (const sec of sections) {
        const top = sec.offsetTop - 130;
        if (window.scrollY >= top) current = sec.id;
      }
      navLinks.forEach((a) => {
        const href = a.getAttribute('href').replace('#', '');
        const match = href === current || (href === 'home' && current === 'info');
        a.classList.toggle('active', match);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    $('#navToggle')?.addEventListener('click', () => {
      drawer.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    });

    const closeDrawer = () => {
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    };
    $('#drawerClose')?.addEventListener('click', closeDrawer);
    $$('[data-drawer-link]', drawer).forEach((el) => el.addEventListener('click', closeDrawer));

    $('#mobileLookupBtn')?.addEventListener('click', () => {
      closeDrawer();
      openModal('lookupModal');
    });
    $('#mobileAdminBtn')?.addEventListener('click', () => {
      closeDrawer();
      global.VendettaAdmin?.open();
    });

    // Modal close buttons & backdrop click
    $$('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    $$('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) closeModal(bd.id);
      });
    });

    // Lookup triggers
    ['#openLookupBtn', '#summaryLookupBtn', '#footerLookupBtn'].forEach((sel) => {
      $(sel)?.addEventListener('click', () => {
        $('#lookupResult').innerHTML = '';
        $('#lookupQuery').value = '';
        openModal('lookupModal');
      });
    });

    // ESC closes modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        $$('.modal-backdrop.open').forEach((m) => closeModal(m.id));
        if (drawer.classList.contains('open')) closeDrawer();
      }
    });

    // Reveal Observer
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    $$('.reveal').forEach((el) => observer.observe(el));
  }

  // ---------- 2. Hero Countdown & 3D Poster Tilt ----------
  function initHeroEffects() {
    const target = new Date(D.EVENT_INFO.dateISO).getTime();
    const tick = () => {
      const diff = Math.max(0, target - Date.now());
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const mins = Math.floor((diff / (1000 * 60)) % 60);
      const secs = Math.floor((diff / 1000) % 60);
      $('#cdDays').textContent = String(days).padStart(2, '0');
      $('#cdHours').textContent = String(hours).padStart(2, '0');
      $('#cdMins').textContent = String(mins).padStart(2, '0');
      $('#cdSecs').textContent = String(secs).padStart(2, '0');
    };
    tick();
    setInterval(tick, 1000);

    const poster = $('#heroPoster');
    if (poster && window.matchMedia('(pointer: fine)').matches) {
      poster.addEventListener('mousemove', (e) => {
        const rect = poster.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        poster.style.transform = `rotateY(${x * 11}deg) rotateX(${-y * 10}deg) scale(1.02)`;
      });
      poster.addEventListener('mouseleave', () => {
        poster.style.transform = '';
      });
    }
  }

  // ---------- 4. Render Ticket Cards & Booking Pills ----------
  function renderTicketCards() {
    const tiers = D.loadTiers();
    const container = $('#ticketCardsContainer');
    if (!container) return;

    const checkIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M20 6L9 17l-5-5"/></svg>`;

    container.innerHTML = tiers.map((tier) => {
      const remaining = Math.max(0, tier.quota - tier.sold);
      const soldPct = Math.min(100, Math.round((tier.sold / Math.max(1, tier.quota)) * 100));
      const isSoldOut = remaining <= 0 || !tier.active;
      const isLow = remaining > 0 && remaining <= Math.ceil(tier.quota * 0.25);

      return `
        <article class="ticket-card ${tier.featured ? 'featured' : ''} ${tier.accent === 'orange' ? 'accent-orange' : ''}">
          <span class="ticket-ribbon">${escapeHTML(isSoldOut ? 'SOLD OUT' : tier.badge)}</span>
          <h3 class="ticket-tier-name">${escapeHTML(tier.name)}</h3>
          <div class="ticket-zone">${escapeHTML(tier.zone)}</div>

          <div class="ticket-price-wrap">
            <div class="ticket-price">${D.formatIDR(tier.price)}</div>
            <div class="ticket-price-note">per tiket • termasuk e-ticket QR &amp; akses venue</div>
          </div>

          <div class="stock-wrap">
            <div class="stock-meta">
              <span class="${isLow ? 'low' : ''}">${isSoldOut ? 'Tiket habis' : isLow ? `Tersisa ${remaining} tiket!` : `Tersedia ${remaining} / ${tier.quota}`}</span>
              <span>${soldPct}% terjual</span>
            </div>
            <div class="stock-bar">
              <div class="stock-fill" style="width:${soldPct}%"></div>
            </div>
          </div>

          <ul class="ticket-benefits">
            ${tier.benefits.map((b) => `<li>${checkIcon}<span>${escapeHTML(b)}</span></li>`).join('')}
          </ul>

          ${isSoldOut
            ? `<button type="button" class="btn btn-outline btn-block" disabled style="opacity:0.45;cursor:not-allowed;">HABIS TERJUAL</button>`
            : `<button type="button" class="btn ${tier.featured ? 'btn-primary' : 'btn-outline'} btn-block" data-select-tier="${tier.id}">BUY NOW</button>`
          }
        </article>
      `;
    }).join('');

    $$('[data-select-tier]', container).forEach((btn) => {
      btn.addEventListener('click', () => {
        selectTier(btn.dataset.selectTier);
        $('#booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => $('#bookingName')?.focus({ preventScroll: true }), 550);
      });
    });

    renderTierPills(tiers);
    updateSummary();
  }

  function renderTierPills(tiers) {
    const pillsWrap = $('#tierSelectorPills');
    if (!pillsWrap) return;

    // Ensure selected tier is valid and available
    let current = tiers.find((t) => t.id === selectedTierId);
    if (!current || !current.active || current.quota - current.sold <= 0) {
      const avail = tiers.find((t) => t.active && t.quota - t.sold > 0);
      if (avail) selectedTierId = avail.id;
    }

    pillsWrap.innerHTML = tiers.map((t) => {
      const rem = Math.max(0, t.quota - t.sold);
      const disabled = !t.active || rem <= 0;
      return `
        <button type="button" class="tier-pill ${t.id === selectedTierId ? 'active' : ''}" data-pill-tier="${t.id}" ${disabled ? 'disabled' : ''}>
          <span class="tier-pill-name">${escapeHTML(t.name)}</span>
          <span class="tier-pill-price">${disabled ? 'SOLD OUT' : D.formatIDR(t.price)}</span>
        </button>
      `;
    }).join('');

    $$('[data-pill-tier]', pillsWrap).forEach((pill) => {
      pill.addEventListener('click', () => selectTier(pill.dataset.pillTier));
    });
  }

  function selectTier(tierId) {
    selectedTierId = tierId;
    const select = $('#bookingTier');
    if (select) select.value = tierId;
    $$('[data-pill-tier]').forEach((p) => {
      p.classList.toggle('active', p.dataset.pillTier === tierId);
    });
    updateSummary();
  }

  // ---------- 6. Booking Form Validation & Live Calculation ----------
  function getActiveTier() {
    return D.loadTiers().find((t) => t.id === selectedTierId) || D.loadTiers()[1];
  }

  function updateSummary() {
    const tier = getActiveTier();
    const qtyInput = $('#bookingQty');
    if (!tier || !qtyInput) return;

    const rem = Math.max(0, tier.quota - tier.sold);
    const maxBuy = Math.min(10, Math.max(1, rem));
    let qty = parseInt(qtyInput.value, 10) || 1;
    if (qty < 1) qty = 1;
    if (qty > maxBuy) qty = maxBuy;
    qtyInput.value = qty;

    $('#sumTierName').textContent = tier.name;
    $('#sumUnitPrice').textContent = D.formatIDR(tier.price);
    $('#sumQty').textContent = `${qty} tiket`;
    $('#sumTotal').textContent = D.formatIDR(tier.price * qty);
    $('#qtyStockHint').textContent = rem > 0 ? `Sisa kuota ${tier.name}: ${rem} tiket` : 'Kuota habis';
  }

  function validateField(id) {
    const val = $('#' + id)?.value.trim() || '';
    let err = '';
    if (id === 'bookingName') {
      if (val.length < 3) err = 'Masukkan nama lengkap minimal 3 karakter.';
    } else if (id === 'bookingPhone') {
      const cleaned = val.replace(/[\s\-+()]/g, '');
      if (!/^(0|62)[0-9]{8,13}$/.test(cleaned)) {
        err = 'Masukkan nomor WhatsApp valid (contoh: 081234567890).';
      }
    } else if (id === 'bookingEmail') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        err = 'Masukkan alamat email yang valid.';
      }
    }
    const errMap = {
      bookingName: 'errName',
      bookingPhone: 'errPhone',
      bookingEmail: 'errEmail'
    };
    const errEl = $('#' + errMap[id]);
    const input = $('#' + id);
    if (errEl) errEl.textContent = err;
    if (input) input.classList.toggle('is-invalid', Boolean(err));
    return !err;
  }

  function initBookingForm() {
    $('#qtyMinus')?.addEventListener('click', () => {
      const inp = $('#bookingQty');
      inp.value = Math.max(1, (parseInt(inp.value, 10) || 1) - 1);
      updateSummary();
    });
    $('#qtyPlus')?.addEventListener('click', () => {
      const tier = getActiveTier();
      const rem = Math.max(0, tier.quota - tier.sold);
      const maxBuy = Math.min(10, Math.max(1, rem));
      const inp = $('#bookingQty');
      inp.value = Math.min(maxBuy, (parseInt(inp.value, 10) || 1) + 1);
      updateSummary();
    });

    ['bookingName', 'bookingPhone', 'bookingEmail'].forEach((id) => {
      $('#' + id)?.addEventListener('blur', () => validateField(id));
      $('#' + id)?.addEventListener('input', () => {
        if ($('#' + id).classList.contains('is-invalid')) validateField(id);
      });
    });

    $('#bookingForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const okName = validateField('bookingName');
      const okPhone = validateField('bookingPhone');
      const okEmail = validateField('bookingEmail');
      const tier = getActiveTier();
      const qty = parseInt($('#bookingQty').value, 10) || 1;
      const rem = Math.max(0, tier.quota - tier.sold);

      if (!tier.active || rem <= 0) {
        $('#errTier').textContent = 'Maaf, kuota kategori ini sudah habis.';
        return;
      }
      if (qty > rem) {
        $('#errQty').textContent = `Jumlah melebihi sisa kuota (${rem} tiket).`;
        return;
      }
      $('#errTier').textContent = '';
      $('#errQty').textContent = '';

      if (!okName || !okPhone || !okEmail) {
        toast('Mohon lengkapi data pemesanan dengan benar.');
        return;
      }

      // Create pending order
      activePendingOrder = {
        code: D.generateBookingCode(),
        name: $('#bookingName').value.trim(),
        phone: $('#bookingPhone').value.trim(),
        email: $('#bookingEmail').value.trim(),
        tierId: tier.id,
        tierName: tier.name,
        qty,
        unitPrice: tier.price,
        total: tier.price * qty,
        paymentMethod: 'QRIS',
        ewalletProvider: '',
        status: 'pending',
        checkedIn: false,
        createdAt: new Date().toISOString()
      };

      const orders = D.loadOrders();
      orders.unshift(activePendingOrder);
      D.saveOrders(orders);

      selectedPaymentId = 'qris';
      paymentSecondsLeft = 15 * 60;
      renderPaymentModal();
      openModal('paymentModal');
    });
  }

  // ---------- 7. Payment Modal ----------
  function startPaymentTimer() {
    if (paymentTimerInterval) clearInterval(paymentTimerInterval);
    const updateClock = () => {
      const el = $('#payCountdownClock');
      if (!el) return;
      const m = String(Math.floor(paymentSecondsLeft / 60)).padStart(2, '0');
      const s = String(paymentSecondsLeft % 60).padStart(2, '0');
      el.textContent = `${m}:${s}`;
      if (paymentSecondsLeft > 0) paymentSecondsLeft--;
    };
    updateClock();
    paymentTimerInterval = setInterval(updateClock, 1000);
  }

  function renderPaymentModal() {
    const order = activePendingOrder;
    const body = $('#paymentModalBody');
    if (!order || !body) return;

    const method = D.PAYMENT_METHODS.find((m) => m.id === selectedPaymentId) || D.PAYMENT_METHODS[0];
    const qrisPayload = `QRIS|VENDETTA-RAP-PAPUA|${order.code}|IDR:${order.total}|SMG2027`;
    const isQRIS = method.id === 'qris';
    const isEwallet = method.id === 'ewallet_gopay';

    body.innerHTML = `
      <div class="pay-timer-bar">
        <div>
          <div class="mono" style="font-size:0.66rem;letter-spacing:0.12em;color:var(--text-secondary);">KODE BOOKING: <strong style="color:#fff;">${order.code}</strong></div>
          <div style="font-size:0.86rem;color:#fff;margin-top:2px;">${escapeHTML(order.name)} • ${order.qty}x ${order.tierName} — <strong style="color:var(--red-bright);">${D.formatIDR(order.total)}</strong></div>
        </div>
        <div style="text-align:right;">
          <div class="mono" style="font-size:0.6rem;color:var(--text-muted);">BATAS WAKTU</div>
          <div class="pay-timer-clock" id="payCountdownClock">15:00</div>
        </div>
      </div>

      <div class="mono" style="font-size:0.7rem;letter-spacing:0.14em;color:var(--text-muted);margin-bottom:10px;text-transform:uppercase;">Pilih Metode Pembayaran</div>
      <div class="pay-methods">
        ${D.PAYMENT_METHODS.map((pm) => `
          <button type="button" class="pay-method-item ${pm.id === selectedPaymentId ? 'active' : ''}" data-pay-id="${pm.id}">
            <span class="pay-radio"></span>
            <span style="text-align:left;">
              <strong style="display:block;font-size:0.94rem;color:#fff;">${escapeHTML(pm.label)}</strong>
              <span style="font-size:0.76rem;color:var(--text-muted);">${escapeHTML(pm.sub)}</span>
            </span>
            <span class="pay-method-badge">${escapeHTML(pm.group)}</span>
          </button>
        `).join('')}
      </div>

      <div class="pay-detail-box">
        ${isQRIS ? `
          <div class="qris-frame">
            <span class="mono" style="font-size:0.7rem;letter-spacing:0.16em;color:#fff;">QRIS • PT VENDETTA LIVE NUSANTARA</span>
            <div class="qr-white-box">
              ${QR.renderSVG(qrisPayload, { size: 176, margin: 2 })}
            </div>
            <div class="mono" style="font-size:0.74rem;color:var(--text-secondary);">NMID: ${method.accountNumber} • Total: <strong style="color:#fff;">${D.formatIDR(order.total)}</strong></div>
          </div>
        ` : `
          <div>
            <span class="mono" style="font-size:0.68rem;letter-spacing:0.14em;color:var(--text-muted);">${escapeHTML(method.group.toUpperCase())} • ${escapeHTML(method.accountName)}</span>
            ${isEwallet ? `
              <div class="ewallet-pills">
                ${['GoPay', 'OVO', 'DANA', 'ShopeePay'].map((w) => `
                  <button type="button" class="ewallet-pill ${selectedEwallet === w ? 'active' : ''}" data-ewallet="${w}">${w}</button>
                `).join('')}
              </div>
            ` : ''}
            <div class="copy-row">
              <div>
                <div class="mono" style="font-size:0.62rem;color:var(--text-muted);">NOMOR ${isEwallet ? 'TUJUAN ' + selectedEwallet.toUpperCase() : 'VIRTUAL ACCOUNT'}</div>
                <div class="copy-num">${escapeHTML(method.accountNumber)}</div>
              </div>
              <button type="button" class="btn btn-outline btn-sm" id="copyPayNumBtn">SALIN</button>
            </div>
            <div class="copy-row" style="margin-top:0;">
              <div>
                <div class="mono" style="font-size:0.62rem;color:var(--text-muted);">NOMINAL TEPAT</div>
                <div class="copy-num" style="color:var(--red-bright);">${D.formatIDR(order.total)}</div>
              </div>
              <button type="button" class="btn btn-outline btn-sm" id="copyAmountBtn">SALIN</button>
            </div>
          </div>
        `}
        <ol class="pay-steps">
          ${method.instructions.map((s) => `<li>${escapeHTML(s)}</li>`).join('')}
        </ol>
      </div>

      <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:space-between;align-items:center;">
        <button type="button" class="btn btn-ghost btn-sm" data-close-modal="paymentModal">Bayar Nanti</button>
        <button type="button" class="btn btn-primary btn-lg" id="confirmPaymentBtn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M20 6L9 17l-5-5"/></svg>
          <span>KONFIRMASI PEMBAYARAN SAYA</span>
        </button>
      </div>
    `;

    $$('[data-pay-id]', body).forEach((el) => {
      el.addEventListener('click', () => {
        selectedPaymentId = el.dataset.payId;
        renderPaymentModal();
      });
    });

    $$('[data-ewallet]', body).forEach((el) => {
      el.addEventListener('click', () => {
        selectedEwallet = el.dataset.ewallet;
        renderPaymentModal();
      });
    });

    $('#copyPayNumBtn')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(method.accountNumber.replace(/\s+/g, ''));
      toast('Nomor pembayaran berhasil disalin!', 'success');
    });

    $('#copyAmountBtn')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(String(order.total));
      toast('Nominal pembayaran berhasil disalin!', 'success');
    });

    $('[data-close-modal="paymentModal"]', body)?.addEventListener('click', () => closeModal('paymentModal'));

    $('#confirmPaymentBtn')?.addEventListener('click', () => confirmOrderPayment(method));
    startPaymentTimer();
  }

  function confirmOrderPayment(method) {
    if (!activePendingOrder) return;
    const btn = $('#confirmPaymentBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span>MEMVERIFIKASI PEMBAYARAN...</span>';
    }

    setTimeout(() => {
      const orders = D.loadOrders();
      const idx = orders.findIndex((o) => o.code === activePendingOrder.code);
      const pmLabel = method.id === 'qris'
        ? 'QRIS'
        : method.id === 'ewallet_gopay'
          ? `E-Wallet (${selectedEwallet})`
          : `Transfer Bank (${method.bankCode})`;

      if (idx !== -1) {
        orders[idx].status = 'paid';
        orders[idx].paymentMethod = pmLabel;
        orders[idx].ewalletProvider = method.id === 'ewallet_gopay' ? selectedEwallet : '';
        orders[idx].paidAt = new Date().toISOString();
        activePendingOrder = orders[idx];
        D.saveOrders(orders);
      }

      // Increment sold count
      const tiers = D.loadTiers();
      const t = tiers.find((x) => x.id === activePendingOrder.tierId);
      if (t) {
        t.sold = Math.min(t.quota, t.sold + activePendingOrder.qty);
        D.saveTiers(tiers);
      }

      closeModal('paymentModal');
      renderTicketCards();
      $('#bookingForm')?.reset();
      $('#bookingQty').value = 1;
      updateSummary();

      showETicket(activePendingOrder, true);
      toast('Pembayaran berhasil! E-Ticket telah diterbitkan.', 'success');
    }, 900);
  }

  // ---------- 8. E-Ticket Rendering & PNG Download ----------
  function showETicket(order, justPaid = false) {
    const body = $('#eticketModalBody');
    if (!body || !order) return;

    const qrPayload = `VENDETTA|${order.code}|${order.tierName}|QTY:${order.qty}|${order.name}`;
    const titleEl = $('#eticketModalTitle');
    if (titleEl) {
      titleEl.textContent = justPaid ? 'Pembayaran Berhasil — E-Ticket Siap!' : `E-Ticket ${order.code}`;
    }

    body.innerHTML = `
      ${justPaid ? `
        <div class="pay-confirm-banner">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/></svg>
          <div>
            <strong>Transaksi Terverifikasi (${escapeHTML(order.paymentMethod)})</strong><br>
            <span style="font-size:0.8rem;opacity:0.9;">Tunjukkan QR Code ini di pintu masuk PRPP Hall A Semarang pada 05 Januari 2027.</span>
          </div>
        </div>
      ` : ''}

      <div class="eticket-wrapper" id="printableTicket">
        <div class="eticket-main">
          <div class="eticket-top">
            <div>
              <div class="mono" style="font-size:0.64rem;letter-spacing:0.18em;color:var(--orange);">LIVE IN SEMARANG // 2027</div>
              <div class="eticket-brand">VENDETTA <span class="text-red">RAP PAPUA</span></div>
            </div>
            <span class="eticket-tier-tag">${escapeHTML(order.tierName)}</span>
          </div>

          <div class="eticket-fields">
            <div>
              <span class="et-lbl">Nama Pemegang Tiket</span>
              <div class="et-val">${escapeHTML(order.name)}</div>
            </div>
            <div>
              <span class="et-lbl">Kode Booking</span>
              <div class="et-val code">${escapeHTML(order.code)}</div>
            </div>
            <div>
              <span class="et-lbl">Tanggal &amp; Waktu</span>
              <div class="et-val">05 JAN 2027 • 17:00 WIB</div>
            </div>
            <div>
              <span class="et-lbl">Jumlah / Total</span>
              <div class="et-val">${order.qty} Tiket • ${D.formatIDR(order.total)}</div>
            </div>
          </div>

          <div style="border-top:1px solid rgba(255,255,255,0.12);padding-top:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="mono" style="font-size:0.66rem;color:var(--text-secondary);">PRPP CONVENTION CENTER — HALL A, SEMARANG</span>
            <span class="eticket-status status-${order.status}">${statusLabel(order.status)}</span>
          </div>
        </div>

        <div class="eticket-stub">
          <div class="qr-white-box">
            ${QR.renderSVG(qrPayload, { size: 152, margin: 2 })}
          </div>
          <div class="mono" style="font-size:0.64rem;letter-spacing:0.12em;color:var(--text-muted);">SCAN AT GATE</div>
          <div class="mono" style="font-size:0.78rem;font-weight:700;color:#fff;margin-top:3px;">${escapeHTML(order.code)}</div>
        </div>
      </div>

      <div class="eticket-actions">
        <button type="button" class="btn btn-primary" id="downloadTicketBtn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
          <span>DOWNLOAD PNG</span>
        </button>
        <button type="button" class="btn btn-outline" id="printTicketBtn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
          <span>CETAK TIKET</span>
        </button>
        <button type="button" class="btn btn-ghost" data-close-modal="eticketModal">Tutup</button>
      </div>
    `;

    $('#downloadTicketBtn')?.addEventListener('click', () => downloadTicketPNG(order, qrPayload));
    $('#printTicketBtn')?.addEventListener('click', () => window.print());
    $('[data-close-modal="eticketModal"]', body)?.addEventListener('click', () => closeModal('eticketModal'));

    openModal('eticketModal');
  }

  function downloadTicketPNG(order, qrPayload) {
    const W = 1200, H = 520;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1e080d');
    bg.addColorStop(0.55, '#0b0b0f');
    bg.addColorStop(1, '#1a0c06');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Outer neon border
    ctx.strokeStyle = '#ff172f';
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    // Dashed stub divider
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(820, 42);
    ctx.lineTo(820, H - 42);
    ctx.stroke();
    ctx.restore();

    // Accent bar
    const bar = ctx.createLinearGradient(56, 0, 420, 0);
    bar.addColorStop(0, '#ff172f');
    bar.addColorStop(1, '#ff7a18');
    ctx.fillStyle = bar;
    ctx.fillRect(56, 56, 180, 6);

    // Title
    ctx.fillStyle = '#ff6b2b';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('OFFICIAL E-TICKET // LIVE IN SEMARANG', 56, 98);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 68px "Barlow Condensed", Impact, sans-serif';
    ctx.fillText('VENDETTA RAP PAPUA', 56, 170);

    // Tier badge
    ctx.fillStyle = '#ff172f';
    ctx.fillRect(56, 198, 180, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(order.tierName, 74, 224);

    // Fields
    const drawField = (label, value, x, y, color = '#ffffff') => {
      ctx.fillStyle = '#8b8b96';
      ctx.font = '600 15px monospace';
      ctx.fillText(label.toUpperCase(), x, y);
      ctx.fillStyle = color;
      ctx.font = 'bold 28px "Barlow Condensed", Arial, sans-serif';
      ctx.fillText(value, x, y + 34);
    };

    drawField('Nama Pemegang Tiket', order.name, 56, 286);
    drawField('Kode Booking', order.code, 440, 286, '#ff2e44');
    drawField('Tanggal & Open Gate', '05 JANUARI 2027 • 17:00 WIB', 56, 376);
    drawField('Jumlah & Total', `${order.qty} Tiket • ${D.formatIDR(order.total)}`, 440, 376);

    ctx.fillStyle = '#a0a0aa';
    ctx.font = '15px monospace';
    ctx.fillText('PRPP CONVENTION CENTER — HALL A, SEMARANG, JAWA TENGAH', 56, 466);

    // QR box on right stub
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(885, 86, 236, 236);
    QR.drawToCanvas(ctx, qrPayload, 895, 96, 216, { margin: 2 });

    ctx.fillStyle = '#a0a0aa';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SCAN AT ENTRY GATE', 1003, 358);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(order.code, 1003, 396);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(statusLabel(order.status), 1003, 434);

    const link = document.createElement('a');
    link.download = `ETicket-${order.code}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    toast(`E-Ticket ${order.code}.png diunduh!`, 'success');
  }

  // ---------- Order Lookup ----------
  function initLookup() {
    $('#lookupForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = $('#lookupQuery').value.trim().toLowerCase();
      const res = $('#lookupResult');
      if (!q) return;

      const matches = D.loadOrders().filter((o) =>
        o.code.toLowerCase() === q || o.email.toLowerCase() === q
      );

      if (!matches.length) {
        res.innerHTML = `<div style="padding:14px;border:1px solid var(--border-red);background:rgba(255,23,47,0.08);border-radius:6px;font-size:0.88rem;color:#fca5a5;">Pesanan dengan kode/email <strong>${escapeHTML(q)}</strong> tidak ditemukan.</div>`;
        return;
      }

      res.innerHTML = matches.map((o) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px;background:#0b0b0f;border:1px solid var(--border-strong);border-radius:6px;margin-bottom:10px;flex-wrap:wrap;">
          <div>
            <div class="mono" style="font-size:0.82rem;font-weight:700;color:var(--red-bright);">${escapeHTML(o.code)}</div>
            <div style="font-weight:700;font-size:0.94rem;">${escapeHTML(o.name)} • ${o.qty}x ${o.tierName}</div>
            <span class="eticket-status status-${o.status}" style="margin-top:4px;">${statusLabel(o.status)}</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-open-ticket="${o.code}">
            ${o.status === 'pending' ? 'BAYAR' : 'LIHAT TIKET'}
          </button>
        </div>
      `).join('');

      $$('[data-open-ticket]', res).forEach((btn) => {
        btn.addEventListener('click', () => {
          const order = D.loadOrders().find((o) => o.code === btn.dataset.openTicket);
          if (!order) return;
          closeModal('lookupModal');
          if (order.status === 'pending') {
            activePendingOrder = order;
            selectedPaymentId = 'qris';
            paymentSecondsLeft = 15 * 60;
            renderPaymentModal();
            openModal('paymentModal');
          } else {
            showETicket(order, false);
          }
        });
      });
    });
  }

  // ---------- 9. FAQ Accordion ----------
  function initFAQ() {
    const list = $('#faqList');
    if (!list) return;
    list.innerHTML = D.FAQ_ITEMS.map((item, i) => `
      <div class="faq-item ${i === 0 ? 'open' : ''}">
        <button type="button" class="faq-q" aria-expanded="${i === 0}">
          <span>
            <span class="faq-q-cat">${escapeHTML(item.category)}</span>
            ${escapeHTML(item.q)}
          </span>
          <span class="faq-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M12 5v14M5 12h14"/></svg>
          </span>
        </button>
        <div class="faq-a" style="${i === 0 ? 'max-height:260px;' : ''}">
          <div class="faq-a-inner">${escapeHTML(item.a)}</div>
        </div>
      </div>
    `).join('');

    $$('.faq-q', list).forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = btn.closest('.faq-item');
        const ans = item.querySelector('.faq-a');
        const isOpen = item.classList.contains('open');

        $$('.faq-item.open', list).forEach((other) => {
          other.classList.remove('open');
          other.querySelector('.faq-a').style.maxHeight = null;
          other.querySelector('.faq-q').setAttribute('aria-expanded', 'false');
        });

        if (!isOpen) {
          item.classList.add('open');
          ans.style.maxHeight = ans.scrollHeight + 24 + 'px';
          btn.setAttribute('aria-expanded', 'true');
        }
      });
    });
  }

  // Expose API for Admin Dashboard sync
  global.VendettaApp = {
    toast,
    refreshTickets: renderTicketCards,
    showETicket,
    statusLabel,
    escapeHTML
  };

  document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initHeroEffects();
    renderTicketCards();
    initBookingForm();
    initLookup();
    initFAQ();
  });
})(window);
