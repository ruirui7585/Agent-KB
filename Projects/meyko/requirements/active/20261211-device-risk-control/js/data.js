/* Meyko MVP Admin — Mock Data for Device Login Details & Device Risk Control */
(function () {
  const BASE_NOW_STR = '2026-12-11 11:38:00';
  const DEFAULT_START = '2026-12-05T00:00';
  const DEFAULT_END = '2026-12-11T23:59';

  const BAN_REASON_OPTIONS = [
    '恶意刷号/作弊',
    '恶意退款',
    '违规炸房/广告',
    '严重违规内容',
    '其他'
  ];

  const BAN_DURATION_OPTIONS = [
    { value: '24h', label: '24小时', hours: 24 },
    { value: '7d', label: '7天', hours: 24 * 7 },
    { value: '30d', label: '30天', hours: 24 * 30 },
    { value: 'permanent', label: '永久封禁', hours: null }
  ];

  // Normalized device registry keyed by full deviceId (real-time source of truth)
  const devices = {
    'ios_4d18a93f7c2b81e06a55f204e8b79c2a': {
      deviceId: 'ios_4d18a93f7c2b81e06a55f204e8b79c2a',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 15 Pro',
      osVersion: '17.6',
      region: '沙特 (SA)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80241930',
          nickname: 'Tariq_Riyadh',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-11-29 18:14:22',
          lastLoginAt: '2026-12-11 11:28:14'
        }
      ]
    },

    'and_9f86c201b7e45a90d3124c88712a3e1b': {
      deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b',
      isInvalid: false,
      platform: 'Android',
      model: 'Pixel 7 Pro',
      osVersion: '13',
      region: '土耳其 (TR)',
      riskTags: ['模拟器', 'Root/越狱'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 2, d30: 3, total: 5 },
      relatedAccounts: [
        {
          uid: '80991402',
          nickname: 'VIP_Coins_Seller',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-11 10:15:02',
          lastLoginAt: '2026-12-11 11:21:47'
        },
        {
          uid: '80991388',
          nickname: 'Cheap_Coins_TR',
          relationType: '注册设备',
          accountStatus: '封禁中',
          firstLoginAt: '2026-12-11 08:42:19',
          lastLoginAt: '2026-12-11 09:50:11'
        },
        {
          uid: '80985120',
          nickname: 'Fast_Topup_TR',
          relationType: '注册设备',
          accountStatus: '注销冷静期',
          firstLoginAt: '2026-12-09 16:20:44',
          lastLoginAt: '2026-12-10 21:05:33'
        },
        {
          uid: '80970415',
          nickname: 'Mina_Agency_04',
          relationType: '注册设备',
          accountStatus: '已注销',
          firstLoginAt: '2026-11-26 14:11:08',
          lastLoginAt: '2026-12-03 19:40:00'
        },
        {
          uid: '80941009',
          nickname: 'Promo_Bot_01',
          relationType: '注册设备',
          accountStatus: '封禁中',
          firstLoginAt: '2026-11-18 09:05:37',
          lastLoginAt: '2026-11-22 23:18:52'
        }
      ]
    },

    'and_7c31f08b92a14e65c8d03f219a04b5e2': {
      deviceId: 'and_7c31f08b92a14e65c8d03f219a04b5e2',
      isInvalid: false,
      platform: 'Android',
      model: 'Galaxy S24',
      osVersion: '14',
      region: '土耳其 (TR)',
      riskTags: ['正常'],
      status: 'temp_banned',
      banUntil: '2026-12-18 12:00',
      banDurationLabel: '7天',
      banReason: '违规炸房/广告',
      banNote: '热门阿语房高频刷屏引流广告，工单 #TS-4821 确认封禁 7 天',
      bannedAt: '2026-12-11 10:55:12',
      bannedBy: '林静 (Risk_Lin)',
      quota: { h24: 1, d30: 2, total: 3 },
      relatedAccounts: [
        {
          uid: '80512764',
          nickname: 'Emre_Istanbul',
          relationType: '注册设备',
          accountStatus: '封禁中',
          firstLoginAt: '2026-12-10 22:10:15',
          lastLoginAt: '2026-12-11 10:54:09'
        },
        {
          uid: '80489102',
          nickname: 'Kaan_Voice',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-02 15:32:40',
          lastLoginAt: '2026-12-08 20:14:06'
        },
        {
          uid: '80401955',
          nickname: 'TR_NightRoom',
          relationType: '注册设备',
          accountStatus: '已注销',
          firstLoginAt: '2026-11-10 11:05:19',
          lastLoginAt: '2026-11-25 08:40:12'
        }
      ]
    },

    'ios_8a02e54d19f73b21c60e4a9812d7f04c': {
      deviceId: 'ios_8a02e54d19f73b21c60e4a9812d7f04c',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 14 Pro Max',
      osVersion: '17.5',
      region: '阿联酋 (AE)',
      riskTags: ['Root/越狱'],
      status: 'perm_banned',
      banUntil: null,
      banDurationLabel: '永久封禁',
      banReason: '恶意退款',
      banNote: 'Apple IAP 连续 4 笔高额充值后恶意 Chargeback 退款，永久拉黑',
      bannedAt: '2026-12-11 10:18:40',
      bannedBy: '陈默 (Risk_Chen)',
      quota: { h24: 0, d30: 1, total: 2 },
      relatedAccounts: [
        {
          uid: '80378219',
          nickname: 'Fahad_Dubai',
          relationType: '注册设备',
          accountStatus: '封禁中',
          firstLoginAt: '2026-12-04 13:22:09',
          lastLoginAt: '2026-12-11 10:12:33'
        },
        {
          uid: '80351044',
          nickname: 'GoldKing_UAE',
          relationType: '注册设备',
          accountStatus: '封禁中',
          firstLoginAt: '2026-11-12 20:48:11',
          lastLoginAt: '2026-12-01 16:09:42'
        },
        {
          uid: '80299801',
          nickname: 'Sami_Host',
          relationType: '仅登录',
          accountStatus: '正常',
          firstLoginAt: '2026-11-29 10:02:18',
          lastLoginAt: '2026-11-30 22:15:04'
        }
      ]
    },

    'and_5e19d47a63b82c10f94e1a2780c3d6a9': {
      deviceId: 'and_5e19d47a63b82c10f94e1a2780c3d6a9',
      isInvalid: false,
      platform: 'Android',
      model: 'Redmi Note 13',
      osVersion: '13',
      region: '埃及 (EG)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 0, total: 0 },
      relatedAccounts: [
        {
          uid: '80998412',
          nickname: 'Guest_998412',
          relationType: '仅登录',
          accountStatus: '正常',
          firstLoginAt: '2026-12-11 09:46:55',
          lastLoginAt: '2026-12-11 09:46:55'
        }
      ]
    },

    'INVALID_EMPTY': {
      deviceId: 'INVALID_EMPTY',
      isInvalid: true,
      platform: 'Android',
      model: 'Unknown Device',
      osVersion: '11',
      region: '埃及 (EG)',
      riskTags: ['模拟器'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 0, total: 0 },
      relatedAccounts: [
        {
          uid: '80664201',
          nickname: 'Layla_Cairo',
          relationType: '仅登录',
          accountStatus: '正常',
          firstLoginAt: '2026-12-11 09:15:20',
          lastLoginAt: '2026-12-11 09:15:20'
        }
      ]
    },

    'ios_2b74c90e18a53f61d049b21e6c5a18d3': {
      deviceId: 'ios_2b74c90e18a53f61d049b21e6c5a18d3',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 16',
      osVersion: '18.1',
      region: '沙特 (SA)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 1, d30: 2, total: 3 },
      relatedAccounts: [
        {
          uid: '80742918',
          nickname: 'Noor_Jeddah',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-10 19:22:08',
          lastLoginAt: '2026-12-11 08:40:12'
        },
        {
          uid: '80701532',
          nickname: 'Noor_Backup',
          relationType: '注册设备',
          accountStatus: '注销冷静期',
          firstLoginAt: '2026-12-01 11:30:05',
          lastLoginAt: '2026-12-06 14:15:39'
        },
        {
          uid: '80611028',
          nickname: 'Amira_KSA',
          relationType: '注册设备',
          accountStatus: '已注销',
          firstLoginAt: '2026-10-19 21:08:50',
          lastLoginAt: '2026-11-11 17:44:22'
        }
      ]
    },

    'and_3a91e64f2c807b15e4d29a08f13c7b40': {
      deviceId: 'and_3a91e64f2c807b15e4d29a08f13c7b40',
      isInvalid: false,
      platform: 'Android',
      model: 'Galaxy A55',
      osVersion: '14',
      region: '土耳其 (TR)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80583210',
          nickname: 'Zeynep_TR',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-03 16:40:28',
          lastLoginAt: '2026-12-10 23:48:19'
        }
      ]
    },

    'ios_6f40b19d83e27a45c190f82d3b7e61a5': {
      deviceId: 'ios_6f40b19d83e27a45c190f82d3b7e61a5',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 13',
      osVersion: '17.4',
      region: '约旦 (JO)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 2 },
      relatedAccounts: [
        {
          uid: '80420911',
          nickname: 'Omar_Amman',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-11-28 13:12:44',
          lastLoginAt: '2026-12-10 21:35:08'
        },
        {
          uid: '80388120',
          nickname: 'Omar_Old',
          relationType: '注册设备',
          accountStatus: '已注销',
          firstLoginAt: '2026-10-08 09:20:15',
          lastLoginAt: '2026-11-02 18:10:00'
        }
      ]
    },

    'and_1d58a72c49f03e81b625c90d4a1e8f77': {
      deviceId: 'and_1d58a72c49f03e81b625c90d4a1e8f77',
      isInvalid: false,
      platform: 'Android',
      model: 'OPPO Reno 11',
      osVersion: '14',
      region: '阿塞拜疆 (AZ)',
      riskTags: ['Root/越狱'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 1, d30: 2, total: 2 },
      relatedAccounts: [
        {
          uid: '80814509',
          nickname: 'Yusuf_Baku',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-10 17:19:50',
          lastLoginAt: '2026-12-10 19:14:27'
        },
        {
          uid: '80792104',
          nickname: 'Baku_Music',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-01 20:05:11',
          lastLoginAt: '2026-12-09 11:28:40'
        }
      ]
    },

    'ios_9c25d81a4e736b02f184a53c90e2d4b8': {
      deviceId: 'ios_9c25d81a4e736b02f184a53c90e2d4b8',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 15',
      osVersion: '18.0',
      region: '卡塔尔 (QA)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80619044',
          nickname: 'Lina_Doha',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-02 09:44:12',
          lastLoginAt: '2026-12-10 16:08:53'
        }
      ]
    },

    'and_8e04f31b76c29d50a148e72b39c5a0d1': {
      deviceId: 'and_8e04f31b76c29d50a148e72b39c5a0d1',
      isInvalid: false,
      platform: 'Android',
      model: 'Xiaomi 14',
      osVersion: '14',
      region: '科威特 (KW)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80501293',
          nickname: 'Khalid_KW',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-11-24 22:18:03',
          lastLoginAt: '2026-12-10 11:52:41'
        }
      ]
    },

    'and_4b62c18e90d35a74f219b80c6e4d29a3': {
      deviceId: 'and_4b62c18e90d35a74f219b80c6e4d29a3',
      isInvalid: false,
      platform: 'Android',
      model: 'POCO X6 Pro',
      osVersion: '14',
      region: '土耳其 (TR)',
      riskTags: ['模拟器'],
      status: 'temp_banned',
      banUntil: '2026-12-14 08:30',
      banDurationLabel: '7天',
      banReason: '恶意刷号/作弊',
      banNote: '疑似批量领取新手金币礼包异常，先封禁设备 7 天观察',
      bannedAt: '2026-12-09 22:30:15',
      bannedBy: '风控运营',
      quota: { h24: 0, d30: 3, total: 4 },
      relatedAccounts: [
        {
          uid: '80882011',
          nickname: 'GiftFarm_08',
          relationType: '注册设备',
          accountStatus: '封禁中',
          firstLoginAt: '2026-12-07 07:10:00',
          lastLoginAt: '2026-12-09 22:19:04'
        },
        {
          uid: '80875402',
          nickname: 'GiftFarm_07',
          relationType: '注册设备',
          accountStatus: '封禁中',
          firstLoginAt: '2026-12-05 14:28:11',
          lastLoginAt: '2026-12-07 06:55:21'
        }
      ]
    },

    'ios_7a13e95f02c48d61b379a40e5f2c81b6': {
      deviceId: 'ios_7a13e95f02c48d61b379a40e5f2c81b6',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 15 Plus',
      osVersion: '17.6',
      region: '土耳其 (TR)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80477125',
          nickname: 'Aylin_Izmir',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-04 18:10:42',
          lastLoginAt: '2026-12-09 18:45:17'
        }
      ]
    },

    'and_0f83b24d61a95c72e308d41f9b6a52c8': {
      deviceId: 'and_0f83b24d61a95c72e308d41f9b6a52c8',
      isInvalid: false,
      platform: 'Android',
      model: 'Honor 90',
      osVersion: '13',
      region: '巴林 (BH)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80392418',
          nickname: 'Hassan_BH',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-11-30 12:04:55',
          lastLoginAt: '2026-12-09 14:32:09'
        }
      ]
    },

    'ios_5c90a41e73b28f64d105e82c4a9f37d2': {
      deviceId: 'ios_5c90a41e73b28f64d105e82c4a9f37d2',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 16 Pro',
      osVersion: '18.1',
      region: '黎巴嫩 (LB)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80310592',
          nickname: 'Maya_Beirut',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-01 21:40:10',
          lastLoginAt: '2026-12-08 23:11:46'
        }
      ]
    },

    'and_2e71d93a58c40f62b194e35a7d8c10f4': {
      deviceId: 'and_2e71d93a58c40f62b194e35a7d8c10f4',
      isInvalid: false,
      platform: 'Android',
      model: 'Galaxy S23 Ultra',
      osVersion: '14',
      region: '土耳其 (TR)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80551908',
          nickname: 'Mert_Ankara',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-11-29 19:50:31',
          lastLoginAt: '2026-12-08 17:26:38'
        }
      ]
    },

    'and_6a42f80c15e93b27d401c68f2a9e53b0': {
      deviceId: 'and_6a42f80c15e93b27d401c68f2a9e53b0',
      isInvalid: false,
      platform: 'Android',
      model: 'Tecno Camon 30',
      osVersion: '14',
      region: '埃及 (EG)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 0, total: 0 },
      relatedAccounts: [
        {
          uid: '80992107',
          nickname: 'Guest_992107',
          relationType: '仅登录',
          accountStatus: '正常',
          firstLoginAt: '2026-12-08 12:04:19',
          lastLoginAt: '2026-12-08 12:04:19'
        }
      ]
    },

    'ios_3d84b06f91c25e73a418d90b6f3e25c1': {
      deviceId: 'ios_3d84b06f91c25e73a418d90b6f3e25c1',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 14',
      osVersion: '17.6',
      region: '沙特 (SA)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 2 },
      relatedAccounts: [
        {
          uid: '80448021',
          nickname: 'Rana_Riyadh',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-11-25 14:22:07',
          lastLoginAt: '2026-12-07 20:51:03'
        }
      ]
    },

    'and_9b15e42c83f70a61d294b50e8c3a76f9': {
      deviceId: 'and_9b15e42c83f70a61d294b50e8c3a76f9',
      isInvalid: false,
      platform: 'Android',
      model: 'Infinix Note 40',
      osVersion: '14',
      region: '埃及 (EG)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80638912',
          nickname: 'Karim_Alex',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-12-01 16:08:44',
          lastLoginAt: '2026-12-07 09:19:45'
        }
      ]
    },

    'ios_1e62c74a90b53d81f240e91c7a5b38d0': {
      deviceId: 'ios_1e62c74a90b53d81f240e91c7a5b38d0',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 13 Pro',
      osVersion: '17.5',
      region: '阿曼 (OM)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80289014',
          nickname: 'Sawsan_Muscat',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-11-19 10:30:11',
          lastLoginAt: '2026-12-06 18:42:30'
        }
      ]
    },

    'and_7f29a85d41c06e32b918f40a2d7c65e3': {
      deviceId: 'and_7f29a85d41c06e32b918f40a2d7c65e3',
      isInvalid: false,
      platform: 'Android',
      model: 'Vivo V30',
      osVersion: '14',
      region: '阿联酋 (AE)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80419283',
          nickname: 'Bilal_Dubai',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-11-22 15:18:29',
          lastLoginAt: '2026-12-05 21:06:14'
        }
      ]
    },

    'ios_0a48f92c63d17e50b824a19f5c3d82e7': {
      deviceId: 'ios_0a48f92c63d17e50b824a19f5c3d82e7',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 12',
      osVersion: '17.3',
      region: '约旦 (JO)',
      riskTags: ['正常'],
      status: 'normal',
      banUntil: null,
      banDurationLabel: '',
      banReason: '',
      banNote: '',
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80194822',
          nickname: 'Yara_Amman',
          relationType: '注册设备',
          accountStatus: '正常',
          firstLoginAt: '2026-11-15 11:02:19',
          lastLoginAt: '2026-11-28 19:24:11'
        }
      ]
    }
  };

  // Login event records (each carries login-time region & appVersion snapshot)
  const loginLogs = [
    // === Top 6 Showcase Scenarios ===
    {
      id: 'log_001',
      loginTime: '2026-12-11 11:28:14',
      deviceId: 'ios_4d18a93f7c2b81e06a55f204e8b79c2a',
      appVersion: 'v1.0.4',
      region: '沙特 (SA)',
      uid: '80241930',
      nickname: 'Tariq_Riyadh',
      loginMethod: 'Apple',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_002',
      loginTime: '2026-12-11 11:21:47',
      deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b',
      appVersion: 'v1.0.1',
      region: '土耳其 (TR)',
      uid: '80991402',
      nickname: 'VIP_Coins_Seller',
      loginMethod: 'Google',
      riskTagsAtLogin: ['模拟器', 'Root/越狱']
    },
    {
      id: 'log_003',
      loginTime: '2026-12-11 10:54:09',
      deviceId: 'and_7c31f08b92a14e65c8d03f219a04b5e2',
      appVersion: 'v1.0.3',
      region: '土耳其 (TR)',
      uid: '80512764',
      nickname: 'Emre_Istanbul',
      loginMethod: '手机号',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_004',
      loginTime: '2026-12-11 10:12:33',
      deviceId: 'ios_8a02e54d19f73b21c60e4a9812d7f04c',
      appVersion: 'v1.0.2',
      region: '阿联酋 (AE)',
      uid: '80378219',
      nickname: 'Fahad_Dubai',
      loginMethod: 'Apple',
      riskTagsAtLogin: ['Root/越狱']
    },
    {
      id: 'log_005',
      loginTime: '2026-12-11 09:46:55',
      deviceId: 'and_5e19d47a63b82c10f94e1a2780c3d6a9',
      appVersion: 'v1.0.4',
      region: '埃及 (EG)',
      uid: '80998412',
      nickname: 'Guest_998412',
      loginMethod: '游客',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_006',
      loginTime: '2026-12-11 09:15:20',
      deviceId: 'INVALID_EMPTY',
      appVersion: 'v1.0.0',
      region: '埃及 (EG)',
      uid: '80664201',
      nickname: 'Layla_Cairo',
      loginMethod: '手机号',
      riskTagsAtLogin: ['模拟器']
    },

    // === Additional Realistic 7-Day Records (Rows 7–22) ===
    {
      id: 'log_007',
      loginTime: '2026-12-11 08:40:12',
      deviceId: 'ios_2b74c90e18a53f61d049b21e6c5a18d3',
      appVersion: 'v1.0.4',
      region: '沙特 (SA)',
      uid: '80742918',
      nickname: 'Noor_Jeddah',
      loginMethod: 'Apple',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_008',
      loginTime: '2026-12-11 08:18:05',
      deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b',
      appVersion: 'v1.0.1',
      region: '土耳其 (TR)',
      uid: '80991388',
      nickname: 'Cheap_Coins_TR',
      loginMethod: 'Google',
      riskTagsAtLogin: ['模拟器', 'Root/越狱']
    },
    {
      id: 'log_009',
      loginTime: '2026-12-10 23:48:19',
      deviceId: 'and_3a91e64f2c807b15e4d29a08f13c7b40',
      appVersion: 'v1.0.4',
      region: '土耳其 (TR)',
      uid: '80583210',
      nickname: 'Zeynep_TR',
      loginMethod: 'Google',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_010',
      loginTime: '2026-12-10 21:35:08',
      deviceId: 'ios_6f40b19d83e27a45c190f82d3b7e61a5',
      appVersion: 'v1.0.3',
      region: '约旦 (JO)',
      uid: '80420911',
      nickname: 'Omar_Amman',
      loginMethod: '手机号',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_011',
      loginTime: '2026-12-10 21:05:33',
      deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b',
      appVersion: 'v1.0.1',
      region: '土耳其 (TR)',
      uid: '80985120',
      nickname: 'Fast_Topup_TR',
      loginMethod: 'Google',
      riskTagsAtLogin: ['模拟器']
    },
    {
      id: 'log_012',
      loginTime: '2026-12-10 19:14:27',
      deviceId: 'and_1d58a72c49f03e81b625c90d4a1e8f77',
      appVersion: 'v1.0.2',
      region: '阿塞拜疆 (AZ)',
      uid: '80814509',
      nickname: 'Yusuf_Baku',
      loginMethod: 'Google',
      riskTagsAtLogin: ['Root/越狱']
    },
    {
      id: 'log_013',
      loginTime: '2026-12-10 16:08:53',
      deviceId: 'ios_9c25d81a4e736b02f184a53c90e2d4b8',
      appVersion: 'v1.0.4',
      region: '卡塔尔 (QA)',
      uid: '80619044',
      nickname: 'Lina_Doha',
      loginMethod: 'Apple',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_014',
      loginTime: '2026-12-10 11:52:41',
      deviceId: 'and_8e04f31b76c29d50a148e72b39c5a0d1',
      appVersion: 'v1.0.4',
      region: '科威特 (KW)',
      uid: '80501293',
      nickname: 'Khalid_KW',
      loginMethod: '手机号',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_015',
      loginTime: '2026-12-09 22:19:04',
      deviceId: 'and_4b62c18e90d35a74f219b80c6e4d29a3',
      appVersion: 'v1.0.1',
      region: '土耳其 (TR)',
      uid: '80882011',
      nickname: 'GiftFarm_08',
      loginMethod: 'Google',
      riskTagsAtLogin: ['模拟器']
    },
    {
      id: 'log_016',
      loginTime: '2026-12-09 18:45:17',
      deviceId: 'ios_7a13e95f02c48d61b379a40e5f2c81b6',
      appVersion: 'v1.0.4',
      region: '土耳其 (TR)',
      uid: '80477125',
      nickname: 'Aylin_Izmir',
      loginMethod: 'Apple',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_017',
      loginTime: '2026-12-09 14:32:09',
      deviceId: 'and_0f83b24d61a95c72e308d41f9b6a52c8',
      appVersion: 'v1.0.3',
      region: '巴林 (BH)',
      uid: '80392418',
      nickname: 'Hassan_BH',
      loginMethod: '手机号',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_018',
      loginTime: '2026-12-08 23:11:46',
      deviceId: 'ios_5c90a41e73b28f64d105e82c4a9f37d2',
      appVersion: 'v1.0.4',
      region: '黎巴嫩 (LB)',
      uid: '80310592',
      nickname: 'Maya_Beirut',
      loginMethod: 'Apple',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_019',
      loginTime: '2026-12-08 17:26:38',
      deviceId: 'and_2e71d93a58c40f62b194e35a7d8c10f4',
      appVersion: 'v1.0.3',
      region: '土耳其 (TR)',
      uid: '80551908',
      nickname: 'Mert_Ankara',
      loginMethod: 'Google',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_020',
      loginTime: '2026-12-08 12:04:19',
      deviceId: 'and_6a42f80c15e93b27d401c68f2a9e53b0',
      appVersion: 'v1.0.3',
      region: '埃及 (EG)',
      uid: '80992107',
      nickname: 'Guest_992107',
      loginMethod: '游客',
      riskTagsAtLogin: ['正常']
    },
    // Page 2 under default 20/page & 7-day filter
    {
      id: 'log_021',
      loginTime: '2026-12-07 20:51:03',
      deviceId: 'ios_3d84b06f91c25e73a418d90b6f3e25c1',
      appVersion: 'v1.0.3',
      region: '沙特 (SA)',
      uid: '80448021',
      nickname: 'Rana_Riyadh',
      loginMethod: 'Apple',
      riskTagsAtLogin: ['正常']
    },
    {
      id: 'log_022',
      loginTime: '2026-12-06 18:42:30',
      deviceId: 'ios_1e62c74a90b53d81f240e91c7a5b38d0',
      appVersion: 'v1.0.2',
      region: '阿曼 (OM)',
      uid: '80289014',
      nickname: 'Sawsan_Muscat',
      loginMethod: 'Apple',
      riskTagsAtLogin: ['正常']
    },

    // === Historical Records outside default 7-day range (visible when expanding date range <= 90 days) ===
    {
      id: 'log_023',
      loginTime: '2026-12-03 19:40:00',
      deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b',
      appVersion: 'v1.0.0',
      region: '土耳其 (TR)',
      uid: '80970415',
      nickname: 'Mina_Agency_04',
      loginMethod: 'Google',
      riskTagsAtLogin: ['模拟器']
    },
    {
      id: 'log_024',
      loginTime: '2026-11-28 19:24:11',
      deviceId: 'ios_0a48f92c63d17e50b824a19f5c3d82e7',
      appVersion: 'v1.0.2',
      region: '约旦 (JO)',
      uid: '80194822',
      nickname: 'Yara_Amman',
      loginMethod: '手机号',
      riskTagsAtLogin: ['正常']
    }
  ];

  // Populate latest appVersion on each device from its newest login log
  loginLogs.forEach((log) => {
    const dev = devices[log.deviceId];
    if (dev && !dev.appVersion) {
      dev.appVersion = log.appVersion;
    }
  });

  window.MeykoDeviceData = {
    BASE_NOW_STR,
    DEFAULT_START,
    DEFAULT_END,
    BAN_REASON_OPTIONS,
    BAN_DURATION_OPTIONS,
    devices,
    loginLogs
  };
})();
