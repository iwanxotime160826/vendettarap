/**
 * Vendetta Rap Papua — Data Layer & LocalStorage Persistence
 * Ready to be swapped with a real REST API / Supabase / Midtrans backend.
 */
(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    TIERS: 'vendetta_tiers_v1',
    ORDERS: 'vendetta_orders_v1',
    ADMIN_PIN: 'vendetta_admin_pin_v1'
  };

  const EVENT_INFO = {
    name: 'VENDETTA RAP PAPUA',
    subtitle: 'LIVE IN SEMARANG',
    tagline: 'LOUDER. RAWER. VENDETTA.',
    dateISO: '2027-01-05T19:00:00+07:00',
    dateDisplay: '05 JANUARI 2027',
    dayDisplay: 'SELASA',
    city: 'Semarang, Jawa Tengah',
    venue: 'PRPP Convention Center — Hall A',
    address: 'Jl. Anjasmoro Raya, Tawangsari, Semarang Barat, Kota Semarang 50144',
    openGate: '17:00 WIB',
    preShow: '18:30 WIB',
    mainSet: '20:00 WIB',
    endTime: '23:00 WIB',
    email: 'tickets@vendettarappapua.id',
    whatsapp: '+62 812-2900-2027',
    instagram: '@vendettarappapua',
    tiktok: '@vendettarappapua'
  };

  const DEFAULT_TIERS = [
    {
      id: 'regular',
      name: 'REGULAR',
      badge: 'GENERAL ACCESS',
      price: 100000,
      quota: 500,
      sold: 312,
      featured: false,
      active: true,
      zone: 'Standing Floor — Zone B',
      accent: 'white',
      benefits: [
        'Akses penuh ke area Standing Floor Zone B',
        'Official E-Ticket dengan QR Code terenkripsi',
        'Akses booth F&B dan official merch stall',
        'Gelang akses festival edisi Semarang 2027',
        'Masuk mulai Open Gate pukul 17:00 WIB'
      ]
    },
    {
      id: 'vip',
      name: 'VIP',
      badge: 'MOST POPULAR',
      price: 200000,
      quota: 250,
      sold: 184,
      featured: true,
      active: true,
      zone: 'Front Pit & Elevated Deck',
      accent: 'red',
      benefits: [
        'Akses Front Pit dekat panggung + Elevated VIP Deck',
        'Fast-track entry lane (tanpa antre reguler)',
        'Exclusive VIP Lanyard & collector holographic pass',
        'Gratis 1 Official Vendetta Poster A3 signed print',
        'Free 1 minuman & akses VIP Bar eksklusif',
        'Akses prioritas pembelian limited edition merch'
      ]
    },
    {
      id: 'backstage',
      name: 'BACKSTAGE',
      badge: 'ALL-ACCESS ULTRA',
      price: 350000,
      quota: 60,
      sold: 41,
      featured: false,
      active: true,
      zone: 'Stage Side & Backstage Lounge',
      accent: 'orange',
      benefits: [
        'Semua benefit VIP + akses Backstage Lounge',
        'Meet & Greet eksklusif + sesi foto bersama Vendetta',
        'Kesempatan menonton soundcheck sebelum Open Gate',
        'Official Limited T-Shirt "LOUDER. RAWER. VENDETTA."',
        'Early entry pukul 16:00 WIB & private concierge',
        'Signed physical commemorative pass edisi terbatas'
      ]
    }
  ];

  const PAYMENT_METHODS = [
    {
      id: 'qris',
      group: 'QRIS',
      label: 'QRIS Instant (Semua Bank & E-Wallet)',
      sub: 'BCA, Mandiri, BRI, GoPay, OVO, DANA, ShopeePay, LinkAja',
      accountName: 'PT VENDETTA LIVE NUSANTARA',
      accountNumber: 'ID10270105009912',
      instructions: [
        'Buka aplikasi mobile banking atau e-wallet pilihanmu.',
        'Pilih menu Scan QR / QRIS lalu arahkan ke kode QR di layar.',
        'Pastikan nama merchant tertera PT VENDETTA LIVE NUSANTARA.',
        'Periksa nominal pembayaran lalu selesaikan transaksi.',
        'Klik tombol "Konfirmasi Pembayaran Saya" untuk menerbitkan E-Ticket.'
      ]
    },
    {
      id: 'bank_bca',
      group: 'Transfer Bank',
      label: 'BCA Virtual Account',
      sub: 'Verifikasi otomatis 24 jam',
      bankCode: 'BCA',
      accountName: 'VENDETTA RAP PAPUA SMG',
      accountNumber: '8870 0812 2900 2027',
      instructions: [
        'Buka m-BCA / myBCA / ATM BCA terdekat.',
        'Pilih Transfer > BCA Virtual Account.',
        'Masukkan nomor VA: 8870 0812 2900 2027.',
        'Konfirmasi nama & nominal sesuai tagihan.',
        'Simpan bukti transfer lalu klik konfirmasi pembayaran.'
      ]
    },
    {
      id: 'bank_mandiri',
      group: 'Transfer Bank',
      label: 'Mandiri Virtual Account',
      sub: 'Livin’ by Mandiri & ATM Mandiri',
      bankCode: 'MANDIRI',
      accountName: 'VENDETTA RAP PAPUA SMG',
      accountNumber: '8902 2027 0105 4418',
      instructions: [
        'Login ke Livin’ by Mandiri lalu pilih menu Bayar.',
        'Cari penyedia jasa "VENDETTA TICKETING" atau kode 8902.',
        'Masukkan nomor VA: 8902 2027 0105 4418.',
        'Periksa detail tagihan dan konfirmasi dengan PIN.',
        'Kembali ke halaman ini untuk menerbitkan E-Ticket.'
      ]
    },
    {
      id: 'bank_bni',
      group: 'Transfer Bank',
      label: 'BNI Virtual Account',
      sub: 'BNI Mobile Banking / wondr',
      bankCode: 'BNI',
      accountName: 'VENDETTA RAP PAPUA SMG',
      accountNumber: '8277 0105 2027 9901',
      instructions: [
        'Buka aplikasi wondr / BNI Mobile Banking.',
        'Pilih menu Transfer > Virtual Account Billing.',
        'Input nomor VA: 8277 0105 2027 9901.',
        'Pastikan nominal sesuai total pesanan.',
        'Selesaikan pembayaran dan tekan tombol konfirmasi.'
      ]
    },
    {
      id: 'ewallet_gopay',
      group: 'E-Wallet',
      label: 'GoPay / OVO / DANA / ShopeePay',
      sub: 'Transfer nomor merchant resmi',
      accountName: 'VENDETTA LIVE SMG',
      accountNumber: '0812-2900-2027',
      instructions: [
        'Pilih e-wallet favoritmu di bawah ini (GoPay, OVO, DANA, atau ShopeePay).',
        'Kirim tepat sesuai nominal total ke nomor 0812-2900-2027 a.n. VENDETTA LIVE SMG.',
        'Atau scan kode QRIS untuk verifikasi super cepat tanpa ketik nomor.',
        'Setelah berhasil, tekan "Konfirmasi Pembayaran Saya".'
      ]
    }
  ];

  const DEFAULT_ORDERS = [
    {
      code: 'VND-SMG-8421',
      name: 'Bima Prakoso',
      phone: '081234567890',
      email: 'bima.prakoso@mail.id',
      tierId: 'vip',
      tierName: 'VIP',
      qty: 2,
      unitPrice: 200000,
      total: 400000,
      paymentMethod: 'QRIS',
      ewalletProvider: '',
      status: 'paid',
      checkedIn: false,
      createdAt: '2026-12-28T14:22:00+07:00'
    },
    {
      code: 'VND-SMG-3910',
      name: 'Mikel Tabuni',
      phone: '081398765432',
      email: 'mikel.tabuni@gmail.com',
      tierId: 'backstage',
      tierName: 'BACKSTAGE',
      qty: 1,
      unitPrice: 350000,
      total: 350000,
      paymentMethod: 'Transfer Bank (BCA)',
      ewalletProvider: '',
      status: 'checked_in',
      checkedIn: true,
      createdAt: '2026-12-27T09:15:00+07:00'
    },
    {
      code: 'VND-SMG-5572',
      name: 'Nadia Kartika',
      phone: '085712349988',
      email: 'nadia.kartika@outlook.com',
      tierId: 'regular',
      tierName: 'REGULAR',
      qty: 3,
      unitPrice: 100000,
      total: 300000,
      paymentMethod: 'E-Wallet (GoPay)',
      ewalletProvider: 'GoPay',
      status: 'paid',
      checkedIn: false,
      createdAt: '2026-12-29T18:40:00+07:00'
    },
    {
      code: 'VND-SMG-7104',
      name: 'Reza Mahendra',
      phone: '082144556677',
      email: 'reza.m@yahoo.com',
      tierId: 'vip',
      tierName: 'VIP',
      qty: 1,
      unitPrice: 200000,
      total: 200000,
      paymentMethod: 'Transfer Bank (Mandiri)',
      ewalletProvider: '',
      status: 'pending',
      checkedIn: false,
      createdAt: '2026-12-30T21:05:00+07:00'
    },
    {
      code: 'VND-SMG-6289',
      name: 'Ester Wenda',
      phone: '081299887766',
      email: 'ester.wenda@gmail.com',
      tierId: 'backstage',
      tierName: 'BACKSTAGE',
      qty: 2,
      unitPrice: 350000,
      total: 700000,
      paymentMethod: 'QRIS',
      ewalletProvider: '',
      status: 'paid',
      checkedIn: false,
      createdAt: '2026-12-31T10:12:00+07:00'
    },
    {
      code: 'VND-SMG-1940',
      name: 'Dimas Setiawan',
      phone: '087833221100',
      email: 'dimas.stwn@mail.id',
      tierId: 'regular',
      tierName: 'REGULAR',
      qty: 2,
      unitPrice: 100000,
      total: 200000,
      paymentMethod: 'E-Wallet (DANA)',
      ewalletProvider: 'DANA',
      status: 'paid',
      checkedIn: false,
      createdAt: '2026-12-31T15:50:00+07:00'
    }
  ];

  const FAQ_ITEMS = [
    {
      category: 'Pembelian Tiket',
      q: 'Bagaimana cara membeli tiket konser Vendetta Rap Papua in Semarang?',
      a: 'Pilih kategori tiket (Regular, VIP, atau Backstage), lalu isi form pemesanan dengan nama lengkap, nomor WhatsApp aktif, email, dan jumlah tiket. Klik Checkout, pilih metode pembayaran (QRIS, Transfer Bank, atau E-Wallet), selesaikan transaksi, dan E-Ticket ber-QR Code akan langsung terbit secara instan.'
    },
    {
      category: 'Pembelian Tiket',
      q: 'Apakah satu orang bisa membeli lebih dari satu tiket sekaligus?',
      a: 'Bisa! Kamu dapat memesan hingga 10 tiket per transaksi. Satu E-Ticket akan memuat kode booking unik beserta total jumlah tiket yang valid untuk jumlah orang yang tertera saat pemindaian di gerbang masuk.'
    },
    {
      category: 'Pembayaran',
      q: 'Metode pembayaran apa saja yang tersedia?',
      a: 'Kami menerima QRIS (kompatibel dengan seluruh mobile banking & e-wallet Indonesia), Transfer Bank Virtual Account (BCA, Mandiri, BNI), serta E-Wallet (GoPay, OVO, DANA, dan ShopeePay). Tidak ada biaya tersembunyi pada total checkout.'
    },
    {
      category: 'Pembayaran',
      q: 'Berapa lama batas waktu pembayaran setelah checkout?',
      a: 'Batas waktu pembayaran adalah 15 menit setelah pesanan dibuat. Jika lewat dari batas waktu, pesanan otomatis dibatalkan agar kuota tiket kembali tersedia bagi penonton lain.'
    },
    {
      category: 'E-Ticket & Masuk',
      q: 'Bagaimana cara menggunakan E-Ticket di lokasi konser?',
      a: 'Cukup tunjukkan QR Code E-Ticket dari layar smartphone kamu (atau versi cetak/unduhan PNG) di meja penukaran gelang saat Open Gate. Pastikan layar memiliki kecerahan cukup dan siapkan kartu identitas asli (KTP/SIM/Kartu Pelajar).'
    },
    {
      category: 'Refund & Reschedule',
      q: 'Apakah tiket yang sudah dibeli bisa di-refund atau dipindahtangankan?',
      a: 'Tiket yang sudah dibayar bersifat non-refundable (tidak dapat dikembalikan), kecuali jika konser dibatalkan secara resmi oleh promotor (refund 100%). Pemindahtanganan tiket diperbolehkan maksimal H-2 dengan konfirmasi ke WhatsApp resmi promotor menyertakan kode booking dan identitas pemilik baru.'
    },
    {
      category: 'Lokasi & Acara',
      q: 'Di mana lokasi tepat konser dan jam berapa Open Gate?',
      a: 'Konser digelar pada Selasa, 5 Januari 2027 di PRPP Convention Center — Hall A, Jl. Anjasmoro Raya, Semarang Barat. Early Entry Backstage dibuka pukul 16:00 WIB, Open Gate umum pukul 17:00 WIB, Pre-Show DJ set pukul 18:30 WIB, dan Main Set Vendetta Rap Papua dimulai tepat pukul 20:00 WIB.'
    },
    {
      category: 'Lokasi & Acara',
      q: 'Apakah ada batasan usia dan barang yang dilarang?',
      a: 'Acara direkomendasikan untuk usia 16+ (di bawah 16 tahun wajib didampingi orang tua/wali). Dilarang membawa senjata tajam, minuman keras dari luar, obat-obatan terlarang, laser pointer, drone, dan kembang api ke dalam area venue.'
    }
  ];

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadTiers() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TIERS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === 3) return parsed;
      }
    } catch (e) {}
    return clone(DEFAULT_TIERS);
  }

  function saveTiers(tiers) {
    try {
      localStorage.setItem(STORAGE_KEYS.TIERS, JSON.stringify(tiers));
    } catch (e) {}
  }

  function loadOrders() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ORDERS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    const seed = clone(DEFAULT_ORDERS);
    saveOrders(seed);
    return seed;
  }

  function saveOrders(orders) {
    try {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    } catch (e) {}
  }

  function getAdminPin() {
    try {
      return localStorage.getItem(STORAGE_KEYS.ADMIN_PIN) || 'vendetta2027';
    } catch (e) {
      return 'vendetta2027';
    }
  }

  function formatIDR(amount) {
    return 'Rp' + Number(amount || 0).toLocaleString('id-ID');
  }

  function generateBookingCode() {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const orders = loadOrders();
    const code = `VND-SMG-${suffix}`;
    if (orders.some((o) => o.code === code)) return generateBookingCode();
    return code;
  }

  function formatDateID(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }) + ' WIB';
    } catch (e) {
      return iso;
    }
  }

  global.VendettaData = {
    EVENT_INFO,
    DEFAULT_TIERS,
    PAYMENT_METHODS,
    FAQ_ITEMS,
    loadTiers,
    saveTiers,
    loadOrders,
    saveOrders,
    getAdminPin,
    formatIDR,
    formatDateID,
    generateBookingCode,
    resetDemo() {
      saveTiers(clone(DEFAULT_TIERS));
      saveOrders(clone(DEFAULT_ORDERS));
    }
  };
})(window);
