/* MEYKO Store Console 1:1 Mock — Complete Test Data (SKU + Orders + Promo + Reports) */
(function (global) {
  'use strict';

  const APPLE_PRICE_POINTS = [
    0.99, 1.99, 2.99, 3.99, 4.99, 6.99, 9.99, 14.99, 19.99, 29.99, 49.99, 79.99, 99.99, 199.99, 299.99, 499.99, 999.99
  ];

  const REGIONS = [
    { code: 'US', name: 'United States', currency: 'USD', symbol: '$', rate: 1.0, vatRate: 0, taxNote: 'Tax exclusive (added at checkout)', enabled: true },
    { code: 'SA', name: 'Saudi Arabia', currency: 'SAR', symbol: 'SAR ', rate: 4.0, vatRate: 0.15, taxNote: 'Includes 15% VAT', enabled: true },
    { code: 'AE', name: 'United Arab Emirates', currency: 'AED', symbol: 'AED ', rate: 3.99, vatRate: 0.05, taxNote: 'Includes 5% VAT', enabled: true },
    { code: 'TR', name: 'Türkiye', currency: 'TRY', symbol: '₺', rate: 39.99, vatRate: 0.20, taxNote: 'Includes 20% KDV', enabled: true },
    { code: 'EG', name: 'Egypt', currency: 'EGP', symbol: 'EGP ', rate: 49.99, vatRate: 0.14, taxNote: 'Includes 14% VAT', enabled: true },
    { code: 'KW', name: 'Kuwait', currency: 'KWD', symbol: 'KWD ', rate: 0.31, vatRate: 0, taxNote: '0% VAT', enabled: true },
    { code: 'QA', name: 'Qatar', currency: 'QAR', symbol: 'QAR ', rate: 3.8, vatRate: 0, taxNote: '0% VAT', enabled: true }
  ];

  function roundLocalPrice(usd, region) {
    if (region.code === 'US') return Number(usd.toFixed(2));
    if (region.code === 'KW') return Number((usd * region.rate).toFixed(2));
    const raw = usd * region.rate;
    if (raw < 10) return Number((Math.ceil(raw) - 0.01).toFixed(2));
    if (raw < 100) return Number((Math.ceil(raw / 5) * 5 - 0.01).toFixed(2));
    return Number((Math.ceil(raw / 10) * 10 - 0.01).toFixed(2));
  }

  function buildRegionalPrices(usd) {
    const map = {};
    REGIONS.forEach((r) => {
      map[r.code] = {
        price: roundLocalPrice(usd, r),
        overridden: false,
        available: r.enabled
      };
    });
    return map;
  }

  const INITIAL_PRODUCTS = [
    {
      id: 'meyko_coins_100',
      coins: 100,
      usdPrice: 0.99,
      gpStatus: 'Active',
      gpMultiQuantity: false,
      gpTaxCategory: 'Digital content — Virtual currency',
      gpPricingTemplate: 'None',
      gpUpdated: 'Dec 8, 2026',
      ascAppleId: '6791000001',
      ascReferenceName: 'MEYKO 100 Coins Pack',
      ascType: 'Consumable',
      ascStatus: 'Approved',
      ascHasScreenshot: true,
      ascReviewNotes: 'Test Account: qa_review@meyko.mock / Pass: Meyko2026!\nPath: Launch MEYKO -> Me Tab -> Wallet -> Tap 100 Coins ($0.99) -> Confirm purchase. Coins credit immediately for voice room gifting.',
      ascTaxCategory: 'App Store Software',
      locales: {
        'en-US': { name: '100 Coins', desc: 'Top up 100 MEYKO Coins for room gifts.' },
        'tr-TR': { name: '100 Altın', desc: 'Oda hediyeleri için 100 MEYKO Altın.' },
        'ar': { name: '100 عملة', desc: 'اشحن 100 عملة MEYKO لهدايا الغرف.' }
      },
      gpRegions: buildRegionalPrices(0.99),
      ascRegions: buildRegionalPrices(0.99)
    },
    {
      id: 'meyko_coins_500',
      coins: 500,
      usdPrice: 4.99,
      gpStatus: 'Active',
      gpMultiQuantity: false,
      gpTaxCategory: 'Digital content — Virtual currency',
      gpPricingTemplate: 'None',
      gpUpdated: 'Dec 8, 2026',
      ascAppleId: '6791000002',
      ascReferenceName: 'MEYKO 500 Coins Pack',
      ascType: 'Consumable',
      ascStatus: 'Approved',
      ascHasScreenshot: true,
      ascReviewNotes: 'Test Account: qa_review@meyko.mock / Pass: Meyko2026!\nPath: Me Tab -> Wallet -> Tap 500 Coins ($4.99).',
      ascTaxCategory: 'App Store Software',
      locales: {
        'en-US': { name: '500 Coins', desc: 'Top up 500 MEYKO Coins for room gifts.' },
        'tr-TR': { name: '500 Altın', desc: 'Oda hediyeleri için 500 MEYKO Altın.' },
        'ar': { name: '500 عملة', desc: 'اشحن 500 عملة MEYKO لهدايا الغرف.' }
      },
      gpRegions: buildRegionalPrices(4.99),
      ascRegions: buildRegionalPrices(4.99)
    },
    {
      id: 'meyko_coins_1000',
      coins: 1000,
      usdPrice: 9.99,
      gpStatus: 'Active',
      gpMultiQuantity: false,
      gpTaxCategory: 'Digital content — Virtual currency',
      gpPricingTemplate: 'MEYKO Standard Tier ($9.99)',
      gpUpdated: 'Dec 8, 2026',
      ascAppleId: '6791000003',
      ascReferenceName: 'MEYKO 1,000 Coins Pack',
      ascType: 'Consumable',
      ascStatus: 'Approved',
      ascHasScreenshot: true,
      ascReviewNotes: 'Test Account: qa_review@meyko.mock / Pass: Meyko2026!\nPath: Me Tab -> Wallet -> Tap 1,000 Coins ($9.99).',
      ascTaxCategory: 'App Store Software',
      locales: {
        'en-US': { name: '1,000 Coins', desc: 'Top up 1,000 MEYKO Coins for voice rooms.' },
        'tr-TR': { name: '1.000 Altın', desc: 'Sesli odalar için 1.000 MEYKO Altın.' },
        'ar': { name: '1,000 عملة', desc: 'اشحن 1,000 عملة MEYKO للغرف الصوتية.' }
      },
      gpRegions: buildRegionalPrices(9.99),
      ascRegions: buildRegionalPrices(9.99)
    },
    {
      id: 'meyko_coins_2000',
      coins: 2000,
      usdPrice: 19.99,
      gpStatus: 'Active',
      gpMultiQuantity: false,
      gpTaxCategory: 'Digital content — Virtual currency',
      gpPricingTemplate: 'None',
      gpUpdated: 'Dec 8, 2026',
      ascAppleId: '6791000004',
      ascReferenceName: 'MEYKO 2,000 Coins Pack',
      ascType: 'Consumable',
      ascStatus: 'Ready to Submit',
      ascHasScreenshot: true,
      ascReviewNotes: 'Test Account: qa_review@meyko.mock / Pass: Meyko2026!\nPath: Me Tab -> Wallet -> Tap 2,000 Coins ($19.99).',
      ascTaxCategory: 'App Store Software',
      locales: {
        'en-US': { name: '2,000 Coins', desc: 'Top up 2,000 MEYKO Coins for voice rooms.' },
        'tr-TR': { name: '2.000 Altın', desc: 'Sesli odalar için 2.000 MEYKO Altın.' },
        'ar': { name: '2,000 عملة', desc: 'اشحن 2,000 عملة MEYKO للغرف الصوتية.' }
      },
      gpRegions: buildRegionalPrices(19.99),
      ascRegions: buildRegionalPrices(19.99)
    },
    {
      id: 'meyko_coins_5000',
      coins: 5000,
      usdPrice: 49.99,
      gpStatus: 'Active',
      gpMultiQuantity: false,
      gpTaxCategory: 'Digital content — Virtual currency',
      gpPricingTemplate: 'None',
      gpUpdated: 'Dec 9, 2026',
      ascAppleId: '6791000005',
      ascReferenceName: 'MEYKO 5,000 Coins Pack',
      ascType: 'Consumable',
      ascStatus: 'Ready to Submit',
      ascHasScreenshot: true,
      ascReviewNotes: 'Test Account: qa_review@meyko.mock / Pass: Meyko2026!\nPath: Me Tab -> Wallet -> Tap 5,000 Coins ($49.99).',
      ascTaxCategory: 'App Store Software',
      locales: {
        'en-US': { name: '5,000 Coins', desc: 'Top up 5,000 MEYKO Coins for luxury gifts.' },
        'tr-TR': { name: '5.000 Altın', desc: 'Özel hediyeler için 5.000 MEYKO Altın.' },
        'ar': { name: '5,000 عملة', desc: 'اشحن 5,000 عملة MEYKO للهدايا الفاخرة.' }
      },
      gpRegions: buildRegionalPrices(49.99),
      ascRegions: buildRegionalPrices(49.99)
    },
    {
      id: 'meyko_coins_10000',
      coins: 10000,
      usdPrice: 99.99,
      gpStatus: 'Active',
      gpMultiQuantity: false,
      gpTaxCategory: 'Digital content — Virtual currency',
      gpPricingTemplate: 'MEYKO High-Value Tier ($99.99)',
      gpUpdated: 'Dec 9, 2026',
      ascAppleId: '6791000006',
      ascReferenceName: 'MEYKO 10,000 Coins Pack',
      ascType: 'Consumable',
      ascStatus: 'Waiting for Review',
      ascHasScreenshot: true,
      ascReviewNotes: 'Test Account: qa_review@meyko.mock / Pass: Meyko2026!\nPath: Me Tab -> Wallet -> Tap 10,000 Coins ($99.99).',
      ascTaxCategory: 'App Store Software',
      locales: {
        'en-US': { name: '10,000 Coins', desc: 'Top up 10,000 MEYKO Coins for VIP gifting.' },
        'tr-TR': { name: '10.000 Altın', desc: 'VIP hediyeler için 10.000 MEYKO Altın.' },
        'ar': { name: '10,000 عملة', desc: 'اشحن 10,000 عملة MEYKO لهدايا VIP.' }
      },
      gpRegions: buildRegionalPrices(99.99),
      ascRegions: buildRegionalPrices(99.99)
    },
    {
      id: 'meyko_coins_20000',
      coins: 20000,
      usdPrice: 199.99,
      gpStatus: 'Draft',
      gpMultiQuantity: false,
      gpTaxCategory: 'Digital content — Virtual currency',
      gpPricingTemplate: 'None',
      gpUpdated: 'Dec 9, 2026',
      ascAppleId: '6791000007',
      ascReferenceName: 'MEYKO 20,000 Coins Pack',
      ascType: 'Consumable',
      ascStatus: 'Missing Metadata',
      ascHasScreenshot: false,
      ascReviewNotes: '',
      ascTaxCategory: 'App Store Software',
      locales: {
        'en-US': { name: '20,000 Coins', desc: 'Top up 20,000 MEYKO Coins instantly.' },
        'tr-TR': { name: '20.000 Altın', desc: 'Anında 20.000 MEYKO Altın yükleyin.' },
        'ar': { name: '20,000 عملة', desc: 'اشحن 20,000 عملة MEYKO فورًا.' }
      },
      gpRegions: buildRegionalPrices(199.99),
      ascRegions: buildRegionalPrices(199.99)
    },
    {
      id: 'meyko_coins_50000',
      coins: 50000,
      usdPrice: 499.99,
      gpStatus: 'Inactive',
      gpMultiQuantity: false,
      gpTaxCategory: 'Digital content — Virtual currency',
      gpPricingTemplate: 'None',
      gpUpdated: 'Dec 9, 2026',
      ascAppleId: '6791000008',
      ascReferenceName: 'MEYKO 50,000 Coins Pack',
      ascType: 'Consumable',
      ascStatus: 'Missing Metadata',
      ascHasScreenshot: false,
      ascReviewNotes: '',
      ascTaxCategory: 'App Store Software',
      locales: {
        'en-US': { name: '50,000 Coins', desc: 'Top up 50,000 MEYKO Coins for mega gifts.' },
        'tr-TR': { name: '50.000 Altın', desc: 'Mega hediyeler için 50.000 MEYKO Altın.' },
        'ar': { name: '50,000 عملة', desc: 'اشحن 50,000 عملة MEYKO للهدايا الكبرى.' }
      },
      gpRegions: buildRegionalPrices(499.99),
      ascRegions: buildRegionalPrices(499.99)
    }
  ];

  const INITIAL_PRICING_TEMPLATES = [
    {
      id: 'tpl_std_999',
      name: 'MEYKO Standard Tier ($9.99)',
      usdPrice: 9.99,
      linkedProducts: ['meyko_coins_1000'],
      updated: 'Dec 8, 2026',
      regions: buildRegionalPrices(9.99)
    },
    {
      id: 'tpl_high_9999',
      name: 'MEYKO High-Value Tier ($99.99)',
      usdPrice: 99.99,
      linkedProducts: ['meyko_coins_10000'],
      updated: 'Dec 9, 2026',
      regions: buildRegionalPrices(99.99)
    }
  ];

  const INITIAL_GP_PROMOS = [
    {
      id: 'promo_ramadan_100',
      name: 'MEYKO Launch Gift (100 Coins)',
      sku: 'meyko_coins_100',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      quota: 50,
      redeemed: 12,
      status: 'Active',
      sampleCodes: ['MKGP-8F2K-9Q1M-4X7P', 'MKGP-3R9T-5W2V-6N8B', 'MKGP-7C4L-1Z6H-2D9J']
    }
  ];

  const INITIAL_GP_ORDERS = [
    {
      orderId: 'GPA.3381-9420-1856-44102',
      internalOrderId: 'MK_ORD_20261209_00108',
      purchaseToken: 'gp_tok_k9x8a2f7v1m4q6p0_sa10000',
      obfuscatedAccountId: 'sha256_uid_4350032',
      date: 'Dec 9, 2026, 15:42 UTC+3',
      buyerEmail: 'sa_whale_test@gmail.com',
      meykoUid: '4350032',
      country: 'SA',
      sku: 'meyko_coins_10000',
      coins: 10000,
      productName: '10,000 Coins',
      amount: 'SAR 399.99',
      localPriceNum: 399.99,
      usdEquiv: '$99.99',
      quantity: 1,
      paymentMethod: 'Mada / Visa via Google Play',
      status: 'Charged',
      consumed: true,
      entitlementRevoked: false,
      voidedReason: null
    },
    {
      orderId: 'GPA.3381-8801-4120-90511',
      internalOrderId: 'MK_ORD_20261209_00112',
      purchaseToken: 'gp_tok_unconsumed_warning_3day',
      obfuscatedAccountId: 'sha256_uid_4350615',
      date: 'Dec 9, 2026, 16:55 UTC+3',
      buyerEmail: 'qa_unconsumed_test@gmail.com',
      meykoUid: '4350615',
      country: 'AE',
      sku: 'meyko_coins_2000',
      coins: 2000,
      productName: '2,000 Coins',
      amount: 'AED 79.99',
      localPriceNum: 79.99,
      usdEquiv: '$19.99',
      quantity: 1,
      paymentMethod: 'Test card, always approves',
      status: 'Charged',
      consumed: false,
      entitlementRevoked: false,
      voidedReason: null
    },
    {
      orderId: 'GPA.3381-7714-5029-88319',
      internalOrderId: 'MK_ORD_20261209_00097',
      purchaseToken: 'gp_tok_pending_tr_carrier_88319',
      obfuscatedAccountId: 'sha256_uid_4350819',
      date: 'Dec 9, 2026, 15:18 UTC+3',
      buyerEmail: 'tr_carrier_test@gmail.com',
      meykoUid: '4350819',
      country: 'TR',
      sku: 'meyko_coins_1000',
      coins: 1000,
      productName: '1,000 Coins',
      amount: '₺399.99',
      localPriceNum: 399.99,
      usdEquiv: '$9.99',
      quantity: 1,
      paymentMethod: 'Turkcell Direct Carrier Billing (Pending)',
      status: 'Pending',
      consumed: false,
      entitlementRevoked: false,
      voidedReason: null
    },
    {
      orderId: 'GPA.3381-4490-8122-77210',
      internalOrderId: 'MK_ORD_20261207_00044',
      purchaseToken: 'gp_tok_refunded_eg_77210',
      obfuscatedAccountId: 'sha256_uid_4350994',
      date: 'Dec 7, 2026, 19:33 UTC+3',
      buyerEmail: 'fraud_test_01@gmail.com',
      meykoUid: '4350994',
      country: 'EG',
      sku: 'meyko_coins_2000',
      coins: 2000,
      productName: '2,000 Coins',
      amount: 'EGP 999.99',
      localPriceNum: 999.99,
      usdEquiv: '$19.99',
      quantity: 1,
      paymentMethod: 'Mastercard •••• 8810',
      status: 'Refunded',
      consumed: true,
      entitlementRevoked: true,
      voidedReason: 'User requested refund (Voided Purchases API synced — Coins deducted)'
    },
    {
      orderId: 'GPA.3381-2093-6610-55017',
      internalOrderId: 'MK_ORD_20261206_00019',
      purchaseToken: 'gp_tok_chargeback_us_55017',
      obfuscatedAccountId: 'sha256_uid_4351102',
      date: 'Dec 6, 2026, 11:12 UTC+3',
      buyerEmail: 'dispute_test_02@gmail.com',
      meykoUid: '4351102',
      country: 'US',
      sku: 'meyko_coins_5000',
      coins: 5000,
      productName: '5,000 Coins',
      amount: '$49.99',
      localPriceNum: 49.99,
      usdEquiv: '$49.99',
      quantity: 1,
      paymentMethod: 'Visa •••• 1111',
      status: 'Chargeback',
      consumed: true,
      entitlementRevoked: true,
      voidedReason: 'Bank Chargeback (voidedSource: 2 — Account frozen by risk engine)'
    }
  ];

  // Apple App Store Server API Orders (Look Up Order ID + Transaction ID + Refund Defense)
  const INITIAL_ASC_ORDERS = [
    {
      orderId: 'MH7K9Q2P1X',
      transactionId: '2000000984120031',
      originalTransactionId: '2000000984120031',
      appAccountToken: '9d2e84b1-4350-4032-a001-meyko04350032',
      internalOrderId: 'MK_IOS_20261209_00201',
      meykoUid: '4350032',
      sandboxEmail: 'sandbox_sa@meyko.mock',
      country: 'SA',
      currency: 'SAR',
      priceMilliunits: 399990,
      priceDisplay: 'SAR 399.99',
      usdEquiv: '$99.99',
      sku: 'meyko_coins_10000',
      coins: 10000,
      productName: '10,000 Coins',
      environment: 'Sandbox',
      purchaseDate: 'Dec 9, 2026, 16:10 UTC+3',
      status: 'Completed', // 'Completed' | 'Consumption Requested' | 'Consumption Sent' | 'Refunded'
      coinsConsumedPercent: 100,
      consumptionReply: null,
      revocationReason: null
    },
    {
      orderId: 'MJ4R8T6V2W',
      transactionId: '2000000984155902',
      originalTransactionId: '2000000984155902',
      appAccountToken: '7c1a50e2-4350-4819-b002-meyko04350819',
      internalOrderId: 'MK_IOS_20261209_00188',
      meykoUid: '4350819',
      sandboxEmail: 'sandbox_tr@meyko.mock',
      country: 'TR',
      currency: 'TRY',
      priceMilliunits: 1999990,
      priceDisplay: '₺1,999.99',
      usdEquiv: '$49.99',
      sku: 'meyko_coins_5000',
      coins: 5000,
      productName: '5,000 Coins',
      environment: 'Sandbox',
      purchaseDate: 'Dec 9, 2026, 14:22 UTC+3',
      status: 'Consumption Requested',
      coinsConsumedPercent: 100,
      consumptionReply: null,
      revocationReason: null
    },
    {
      orderId: 'MK9N1B5C8D',
      transactionId: '2000000984003318',
      originalTransactionId: '2000000984003318',
      appAccountToken: '2f8b19c0-4350-4994-c003-meyko04350994',
      internalOrderId: 'MK_IOS_20261208_00076',
      meykoUid: '4350994',
      sandboxEmail: 'sandbox_us@meyko.mock',
      country: 'US',
      currency: 'USD',
      priceMilliunits: 9990,
      priceDisplay: '$9.99',
      usdEquiv: '$9.99',
      sku: 'meyko_coins_1000',
      coins: 1000,
      productName: '1,000 Coins',
      environment: 'Sandbox',
      purchaseDate: 'Dec 8, 2026, 20:05 UTC+3',
      status: 'Refunded',
      coinsConsumedPercent: 40,
      consumptionReply: {
        consumptionStatus: '2 (PARTIALLY_CONSUMED)',
        refundPreference: '2 (DECLINE)',
        submittedAt: 'Dec 8, 2026, 21:00 UTC+3'
      },
      revocationReason: '0 (Other / User requested refund — 1,000 Coins deducted)'
    }
  ];

  const INITIAL_GP_TESTERS = [
    { email: 'pm.meyko.test@gmail.com', role: 'PM Acceptance', region: 'US / Global', added: 'Dec 8, 2026' },
    { email: 'qa.saudi.test@gmail.com', role: 'QA MENA RTL', region: 'Saudi Arabia (SAR)', added: 'Dec 8, 2026' },
    { email: 'qa.turkey.test@gmail.com', role: 'QA Turkey', region: 'Türkiye (TRY)', added: 'Dec 8, 2026' },
    { email: 'dev.android.test@gmail.com', role: 'Android Billing Dev', region: 'United States (USD)', added: 'Dec 9, 2026' }
  ];

  const INITIAL_ASC_SANDBOX_TESTERS = [
    {
      email: 'sandbox_sa@meyko.mock',
      firstName: 'Khalid',
      lastName: 'QA-SA',
      country: 'Saudi Arabia',
      interruptPurchases: false,
      renewalRate: 'Monthly = 5 min',
      purchasesCount: 4
    },
    {
      email: 'sandbox_tr@meyko.mock',
      firstName: 'Emre',
      lastName: 'QA-TR',
      country: 'Türkiye',
      interruptPurchases: true,
      renewalRate: 'Monthly = 5 min',
      purchasesCount: 2
    },
    {
      email: 'sandbox_us@meyko.mock',
      firstName: 'Alex',
      lastName: 'PM-US',
      country: 'United States',
      interruptPurchases: false,
      renewalRate: 'Monthly = 5 min',
      purchasesCount: 7
    }
  ];

  const INITIAL_ASC_KEYS = [
    {
      name: 'MEYKO Backend IAP Verifier (TEST)',
      keyId: '8K9M2TEST1',
      status: 'Active',
      generatedBy: 'Shilv PM (Test)',
      generatedDate: 'Dec 8, 2026',
      downloaded: true
    }
  ];

  const GP_RTDN_PAYLOADS = {
    PURCHASED: {
      title: 'ONE_TIME_PRODUCT_PURCHASED (notificationType: 1)',
      desc: '用户完成一次性商品付款（含 Pending 延迟支付结算成功）。服务端收到后用 purchaseToken 调 purchases.products.get 验单 → 幂等发币 → 调用 consume 消耗。',
      json: {
        version: '1.0',
        packageName: 'com.meyko.live',
        eventTimeMillis: '1796815320412',
        oneTimeProductNotification: {
          version: '1.0',
          notificationType: 1,
          purchaseToken: 'gp_tok_k9x8a2f7v1m4q6p0_sa10000',
          sku: 'meyko_coins_10000'
        },
        _meykoBackendVerificationResult: {
          orderId: 'GPA.3381-9420-1856-44102',
          purchaseState: 0,
          consumptionState: 0,
          obfuscatedExternalAccountId: 'sha256_uid_4350032',
          obfuscatedExternalProfileId: 'MK_ORD_20261209_00108',
          actionRequired: '1. Idempotency check (orderId); 2. Credit 10,000 Coins; 3. Call purchases.products.consume within 3 days!'
        }
      }
    },
    CANCELED: {
      title: 'ONE_TIME_PRODUCT_CANCELED (notificationType: 2)',
      desc: 'Pending 延迟支付超时未付或被用户取消。服务端关闭内部待支付订单，严禁发币。',
      json: {
        version: '1.0',
        packageName: 'com.meyko.live',
        eventTimeMillis: '1796816900105',
        oneTimeProductNotification: {
          version: '1.0',
          notificationType: 2,
          purchaseToken: 'gp_tok_pending_tr_carrier_88319',
          sku: 'meyko_coins_1000'
        },
        _meykoAction: 'Mark internal order CANCELED. Do NOT grant coins.'
      }
    },
    VOIDED: {
      title: 'VOIDED_PURCHASE (Voided Purchases API / RTDN)',
      desc: '用户退款、运营撤权退款或银行拒付（Chargeback）。服务端必须自动扣回已发金币，若余额不足形成负余额则冻结账号风控拦截！',
      json: {
        version: '1.0',
        packageName: 'com.meyko.live',
        eventTimeMillis: '1796821120988',
        voidedPurchaseNotification: {
          purchaseToken: 'gp_tok_refunded_eg_77210',
          orderId: 'GPA.3381-4490-8122-77210',
          productType: 2,
          refundType: 1
        },
        _voidedPurchasesApiFields: {
          voidedReason: '1 (Remorse) | 2 (Not_received) | 5 (Accidental) | 7 (Fraud)',
          voidedSource: '0 (User) | 1 (Developer) | 2 (Google)',
          meykoRiskAction: 'Deduct 2,000 Coins. If balance < 0 -> freeze gifting & flag account.'
        }
      }
    }
  };

  const ASC_ASSN_PAYLOADS = {
    CONSUMPTION_REQUEST: {
      title: 'CONSUMPTION_REQUEST（12 小时防恶意退款黄金窗口！）',
      desc: '用户在苹果发起退款申请时，Apple 先推此事件询问 MEYKO 后台用户是否已把金币消费掉。后端须在 12 小时内调 Send Consumption Information API 上报「已送礼消耗 100% + 历史充值/活跃天数」，显著降低恶意退款通过率！',
      json: {
        notificationType: 'CONSUMPTION_REQUEST',
        notificationUUID: 'f8c2a910-5e14-4d02-a389-meyko0001test',
        version: '2.0',
        signedDate: 1796815900000,
        data: {
          appAppleId: 6790001234,
          bundleId: 'com.meyko.live',
          environment: 'Sandbox',
          decodedTransactionInfo: {
            transactionId: '2000000984155902',
            originalTransactionId: '2000000984155902',
            productId: 'meyko_coins_5000',
            type: 'Consumable',
            quantity: 1,
            currency: 'TRY',
            price: 1999990,
            appAccountToken: '7c1a50e2-4350-4819-b002-meyko04350819'
          }
        },
        _meykoRequiredReplyWithin12Hours: {
          endpoint: 'PUT /inApps/v1/transactions/consumption/2000000984155902',
          customerConsented: true,
          consumptionStatus: '3 (FULLY_CONSUMED — User already gifted 5,000 Coins)',
          accountTenure: '4 (30-90 days)',
          lifetimeDollarsPurchased: '5 ($500-$999.99)',
          refundPreference: '2 (DECLINE)'
        }
      }
    },
    REFUND: {
      title: 'REFUND（苹果已批准退款）',
      desc: '苹果最终批准退款并扣回结算款。服务端收到后按 transactionId 定位订单，扣减对应金币；若金币已被消费导致负余额，自动封禁/限制充值与送礼。',
      json: {
        notificationType: 'REFUND',
        notificationUUID: 'a1b9c022-7731-41e8-99b4-meyko0002test',
        version: '2.0',
        signedDate: 1796820400000,
        data: {
          appAppleId: 6790001234,
          bundleId: 'com.meyko.live',
          environment: 'Sandbox',
          decodedTransactionInfo: {
            transactionId: '2000000984003318',
            productId: 'meyko_coins_1000',
            revocationDate: 1796820395000,
            revocationReason: 0,
            appAccountToken: '2f8b19c0-4350-4994-c003-meyko04350994'
          }
        },
        _meykoRiskAction: 'Revoke 1,000 Coins (idempotent by transactionId). Freeze account if balance < 0.'
      }
    },
    REFUND_REVERSED: {
      title: 'REFUND_REVERSED（退款撤销）',
      desc: '极少数情况下苹果撤销了此前的退款判定。服务端通知风控/客服复核，按业务口径决定是否恢复金币与解封账号。',
      json: {
        notificationType: 'REFUND_REVERSED',
        notificationUUID: 'c4e0d831-1182-4a09-88f1-meyko0003test',
        version: '2.0',
        signedDate: 1796839900000,
        data: {
          bundleId: 'com.meyko.live',
          environment: 'Sandbox',
          decodedTransactionInfo: {
            transactionId: '2000000984003318',
            productId: 'meyko_coins_1000'
          }
        }
      }
    },
    ONE_TIME_CHARGE: {
      title: 'ONE_TIME_CHARGE（一次性购买通知）',
      desc: 'StoreKit 2 一次性消耗型商品支付成功通知。结合客户端上报的 transactionId 走同一套幂等发币逻辑（KB-003）。',
      json: {
        notificationType: 'ONE_TIME_CHARGE',
        notificationUUID: 'e2f91a04-9021-4cc2-b102-meyko0004test',
        version: '2.0',
        signedDate: 1796815100000,
        data: {
          bundleId: 'com.meyko.live',
          environment: 'Sandbox',
          decodedTransactionInfo: {
            transactionId: '2000000984120031',
            productId: 'meyko_coins_10000',
            type: 'Consumable',
            currency: 'SAR',
            price: 399990,
            appAccountToken: '9d2e84b1-4350-4032-a001-meyko04350032'
          }
        }
      }
    }
  };

  const PRD_MAPPING_ROWS = [
    {
      dim: '1. 商品 ID（SKU）命名与锁定',
      google: 'One-time products → Product ID：≤40 字符，仅允许小写 a-z、0-9、_、.；创建后不可修改，删除后永久不可复用。',
      apple: 'In-App Purchases → Product ID：2~100 字符（a-zA-Z0-9._）；创建后不可修改，删除后永久不可复用。',
      meykoPrd: '双端强制统一小写 SKU（如 meyko_coins_100 ~ meyko_coins_50000），写入后端唯一商品配置表；禁止按活动文案起名，避免后期无法复用。'
    },
    {
      dim: '2. 订单号与交易凭证映射',
      google: 'Web 后台 Order management 可直接输入 GPA.xxxx-xxxx-xxxx-xxxxx 查单；服务端用 purchaseToken 调 purchases.products.get 校验。',
      apple: '苹果 Web 后台不展示单笔用户订单！用户邮件收据上有 10 位 Order ID（如 MH7K9Q2P1X），须调 App Store Server API Look Up Order ID 查出 transactionId。',
      meykoPrd: 'MEYKO 自建充值后台必须同时落库：内部订单号（MK_ORD_xxx）、商店订单号（GPA.xxx / Apple Order ID）、transactionId/purchaseToken，客服按任一单号 1 秒查单！'
    },
    {
      dim: '3. 消耗机制与 3 天自动退款红线',
      google: 'One-time product 无“消耗/非消耗”单选框，由客户端/服务端调用 consume 决定是否可重复买；3 天内不 consume 自动全额退款！',
      apple: '创建时必选 Consumable（选错为 Non-Consumable 无法修改）；不支持 Family Sharing；发币后客户端调用 StoreKit 2 Transaction.finish()。',
      meykoPrd: 'PRD 写死顺序：「服务端验单发币成功 → 立即触发 consume / finishTransaction」；严禁先消耗再发币致掉单，严禁漏消耗触发 3 天自动退款。'
    },
    {
      dim: '4. 幂等防重发币（KB-003）',
      google: '唯一凭证：orderId（GPA.xxxx）与 purchaseToken；客户端上报与 RTDN 推送可能同时到达。',
      apple: '唯一凭证：transactionId（StoreKit 2 JWS 签名）；客户端回传与 ASSN V2 通知可能并发到达。',
      meykoPrd: '服务端对第三方 transactionId / orderId 建数据库唯一索引 + 分布式锁，无论前端重试、断网重连还是双通道回调，同一笔单绝只发 1 次金币。'
    },
    {
      dim: '5. 账号绑定与防串号（KB-018）',
      google: '拉起支付时必传 obfuscatedAccountId（MEYKO userId 脱敏值）与 obfuscatedProfileId（内部订单号）。',
      apple: 'StoreKit 2 拉起支付时必传 appAccountToken（UUID，服务端映射内部订单与 userId）。',
      meykoPrd: '本地未完成交易缓存绑定 userId；用户切小号或掉单重登补单时，服务端优先认订单绑定的原始下单 userId 发币，防串号资损。'
    },
    {
      dim: '6. 多国定价、税率与抽成',
      google: '自定义基准价，中东/土耳其展示价含 VAT/KDV（SA 15% / AE 5% / TR 20% / EG 14%）；支持单国覆盖与 Pricing templates。',
      apple: '900 固定价格点；以 US USD 为基准 Equalize Prices 或单国改价；抽成 30%（小微计划 15%）；API 返回 price 为千分位整数（milliunits）。',
      meykoPrd: '客户端充值页价格必须实时读取 SDK 返回的 localizedPrice（禁止写死 $9.99）；金币数只绑定 SKU 档位；余额展示遵循 Floor 向下取整（KB-009）。'
    },
    {
      dim: '7. 多语本地化字数限制',
      google: 'Name ≤55 字符（建议 ≤25），Description ≤200 字符；支持 en-US / tr-TR / ar。',
      apple: 'Display Name ≤30 字符，Description ≤45 字符；每个上架语种均需配置。',
      meykoPrd: '双端三语文案统一按苹果最短上限撰写（名称 ≤30、描述 ≤45）；阿语页面执行 RTL 镜像，价格数字、货币符号与金币数豁免翻转（KB-005）。'
    },
    {
      dim: '8. 异步回调与延迟支付（Pending）',
      google: 'Monetization setup 配置 Cloud Pub/Sub RTDN；中东/土耳其线下现金/运营商代扣会产生 Pending 订单。',
      apple: 'App Information 配置 ASSN V2（Production + Sandbox URL）；儿童 Ask to Buy 或弱网中断产生未完成交易。',
      meykoPrd: 'Pending 状态绝不发币，前端展示“Payment Pending”；App 启动、切回前台（onResume）及收到服务端推送时自动静默补单。'
    },
    {
      dim: '9. 退款风控与 12 小时抗辩',
      google: 'Order management 退款勾选 Remove entitlement 或银行 Chargeback → 进入 Voided Purchases API。',
      apple: '用户申请退款先推 CONSUMPTION_REQUEST（12 小时回复期）→ 批准后推 REFUND。',
      meykoPrd: '1）接入 Apple Send Consumption Information API，12 小时内自动回传金币消耗比例反驳恶意退款；2）收到 REFUND / Voided 后自动扣币，余额变负即冻结风控。'
    },
    {
      dim: '10. 首次建品、提审与结算前置',
      google: '必须先上传含 BILLING 权限的 .aab 至 Internal testing 轨道才能建商品；每月 15 日左右打款（T+15）。',
      apple: '1）Paid Apps Agreement 必须先 Active（否则 StoreKit 返回空数组）；2）首次内购须传 ≥640×920 审图并绑 App 1.0 提审；结算周期约 T+33~45 天。',
      meykoPrd: '排期提前 2 周启动邓白氏、银行卡与 W-8BEN-E 税务审批；UI 提前出齐充值弹窗审图；QA 必测慢卡 Pending、中断恢复与模拟退款。'
    }
  ];

  global.MEYKO_MOCK_DATA = {
    APPLE_PRICE_POINTS,
    REGIONS,
    roundLocalPrice,
    buildRegionalPrices,
    INITIAL_PRODUCTS,
    INITIAL_PRICING_TEMPLATES,
    INITIAL_GP_PROMOS,
    INITIAL_GP_ORDERS,
    INITIAL_ASC_ORDERS,
    INITIAL_GP_TESTERS,
    INITIAL_ASC_SANDBOX_TESTERS,
    INITIAL_ASC_KEYS,
    GP_RTDN_PAYLOADS,
    ASC_ASSN_PAYLOADS,
    PRD_MAPPING_ROWS
  };
})(window);
