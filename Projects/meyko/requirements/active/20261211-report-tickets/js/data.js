/* Meyko MVP Admin — Mock Data for Report Tickets
 * Currency rule: Strictly "Coins (金币)" only.
 * Evidence rule: C-end reports do NOT support image upload; snapshots are system-frozen text/room/profile metadata only.
 */
(function () {
  const BASE_NOW_STR = '2026-12-11 11:38:00';

  const REPORT_REASONS = [
    { value: '未成年人安全违规', label: '未成年人安全违规', isHighRisk: true },
    { value: '暴力威胁 / 违法违规', label: '暴力威胁 / 违法违规', isHighRisk: true },
    { value: '色情低俗内容', label: '色情低俗内容', isHighRisk: true },
    { value: '宗教政治敏感 / 仇恨言论', label: '宗教政治敏感 / 仇恨言论', isHighRisk: true },
    { value: '广告引流 / 刷屏炸房', label: '广告引流 / 刷屏炸房', isHighRisk: false },
    { value: '辱骂骚扰 / 人身攻击', label: '辱骂骚扰 / 人身攻击', isHighRisk: false },
    { value: '诈骗 / 诱导私下交易', label: '诈骗 / 诱导私下交易', isHighRisk: false },
    { value: '冒充官方或他人', label: '冒充官方或他人', isHighRisk: false },
    { value: '恶意退款 / 支付违规', label: '恶意退款 / 支付违规', isHighRisk: false, cEndReport: false },
    { value: '恶意刷号 / 异常作弊', label: '恶意刷号 / 异常作弊', isHighRisk: false },
    { value: '其他违反服务条款', label: '其他违反服务条款', isHighRisk: false }
  ];

  const HIGH_RISK_SET = new Set(REPORT_REASONS.filter((r) => r.isHighRisk).map((r) => r.value));

  const RESTRICT_TYPES = [
    { value: 'mute_chat', label: '禁言' },
    { value: 'ban_mic', label: '禁上麦' },
    { value: 'ban_dm', label: '禁私信' }
  ];

  const RESTRICT_DURATIONS = [
    { value: '1h', label: '1小时' },
    { value: '24h', label: '24小时' },
    { value: '7d', label: '7天' },
    { value: '30d', label: '30天' }
  ];

  const BAN_DURATIONS = [
    { value: '24h', label: '24小时' },
    { value: '7d', label: '7天' },
    { value: '30d', label: '30天' },
    { value: 'permanent', label: '永久封禁' }
  ];

  // Initial daily metrics: 27 / 42 = 64.3%, 197 / 200 = 98.5%
  const kpiMetrics = {
    todayProcessed: 42,
    todayPunished: 27,
    slaCompliant: 197,
    slaTotal: 200,
    banAccount: 12,
    banDevice: 5,
    restrict: 15
  };

  /* =========================================================================
     Cross-Module Device Registry (Linked with Device Risk Control)
     ========================================================================= */
  const devices = {
    'ios_6f40b19d83e27a45c190f82d3b7e61a5': {
      deviceId: 'ios_6f40b19d83e27a45c190f82d3b7e61a5',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 13',
      osVersion: '17.4',
      region: '约旦 (JO)',
      riskTags: ['正常'],
      status: 'normal',
      lastActiveText: '6分钟前活跃',
      lastActiveDaysAgo: 0,
      quota: { h24: 0, d30: 1, total: 2 },
      relatedAccounts: [
        {
          uid: '8041209',
          nickname: 'Karim_Talk',
          relationType: '注册设备',
          accountStatus: '正常',
          activeDays7d: 5,
          rechargeUsd: 85,
          lastLoginAt: '2026-12-11 11:32:10',
          activeIn30d: true
        },
        {
          uid: '80388120',
          nickname: 'Karim_Old',
          relationType: '注册设备',
          accountStatus: '已注销',
          activeDays7d: 0,
          rechargeUsd: 0,
          lastLoginAt: '2026-11-02 18:10:00',
          activeIn30d: false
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
      status: 'normal',
      lastActiveText: '15分钟前活跃',
      lastActiveDaysAgo: 0,
      quota: { h24: 1, d30: 2, total: 3 },
      relatedAccounts: [
        {
          uid: '80512764',
          nickname: 'Emre_Istanbul',
          relationType: '注册设备',
          accountStatus: '正常',
          activeDays7d: 4,
          rechargeUsd: 120,
          lastLoginAt: '2026-12-11 11:23:05',
          activeIn30d: true
        },
        {
          uid: '80612290',
          nickname: 'Kaan_Voice',
          relationType: '注册设备',
          accountStatus: '正常',
          activeDays7d: 6,
          rechargeUsd: 280,
          lastLoginAt: '2026-12-11 08:42:19',
          activeIn30d: true
        },
        {
          uid: '80401955',
          nickname: 'TR_NightRoom',
          relationType: '注册设备',
          accountStatus: '已注销',
          activeDays7d: 0,
          rechargeUsd: 0,
          lastLoginAt: '2026-11-05 08:40:12',
          activeIn30d: false
        }
      ]
    },

    'ios_4d18a93f7c2b81e06a55f204e8b79c2a': {
      deviceId: 'ios_4d18a93f7c2b81e06a55f204e8b79c2a',
      isInvalid: false,
      platform: 'iOS',
      model: 'iPhone 15 Pro',
      osVersion: '17.6',
      region: '沙特 (SA)',
      riskTags: ['正常'],
      status: 'normal',
      lastActiveText: '3分钟前活跃',
      lastActiveDaysAgo: 0,
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80241930',
          nickname: 'Tariq_Riyadh',
          relationType: '注册设备',
          accountStatus: '正常',
          activeDays7d: 7,
          rechargeUsd: 1500,
          lastLoginAt: '2026-12-11 11:35:04',
          activeIn30d: true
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
      lastActiveText: '28分钟前活跃',
      lastActiveDaysAgo: 0,
      quota: { h24: 2, d30: 3, total: 5 },
      relatedAccounts: [
        {
          uid: '80991402',
          nickname: 'VIP_Coins_Seller',
          relationType: '注册设备',
          accountStatus: '正常',
          activeDays7d: 3,
          rechargeUsd: 0,
          lastLoginAt: '2026-12-11 11:10:12',
          activeIn30d: true
        },
        {
          uid: '80991388',
          nickname: 'Cheap_Coins_TR',
          relationType: '注册设备',
          accountStatus: '封禁中',
          activeDays7d: 1,
          rechargeUsd: 0,
          lastLoginAt: '2026-12-11 09:50:11',
          activeIn30d: true
        },
        {
          uid: '80985120',
          nickname: 'Fast_Topup_TR',
          relationType: '注册设备',
          accountStatus: '注销冷静期',
          activeDays7d: 0,
          rechargeUsd: 0,
          lastLoginAt: '2026-12-10 21:05:33',
          activeIn30d: true
        },
        {
          uid: '80970415',
          nickname: 'Smurf_Report_01',
          relationType: '注册设备',
          accountStatus: '封禁中',
          activeDays7d: 0,
          rechargeUsd: 0,
          lastLoginAt: '2026-12-03 19:40:00',
          activeIn30d: false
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
      lastActiveText: '36天前活跃（无效设备标识）',
      lastActiveDaysAgo: 36,
      quota: { h24: 0, d30: 0, total: 0 },
      relatedAccounts: []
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
      lastActiveText: '2026-12-10 21:10',
      lastActiveDaysAgo: 1,
      quota: { h24: 0, d30: 1, total: 2 },
      relatedAccounts: [
        {
          uid: '80378219',
          nickname: 'Fahad_Dubai',
          relationType: '注册设备',
          accountStatus: '封禁中',
          activeDays7d: 4,
          rechargeUsd: 460,
          lastLoginAt: '2026-12-10 21:10:09',
          activeIn30d: true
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
      status: 'normal',
      lastActiveText: '2026-12-10 18:30',
      lastActiveDaysAgo: 1,
      quota: { h24: 0, d30: 2, total: 3 },
      relatedAccounts: [
        {
          uid: '80882011',
          nickname: 'Promo_Host_TR',
          relationType: '注册设备',
          accountStatus: '禁上麦中',
          activeDays7d: 2,
          rechargeUsd: 20,
          lastLoginAt: '2026-12-10 18:30:14',
          activeIn30d: true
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
      lastActiveText: '2小时前活跃',
      lastActiveDaysAgo: 0,
      quota: { h24: 0, d30: 1, total: 1 },
      relatedAccounts: [
        {
          uid: '80742918',
          nickname: 'Noor_Jeddah',
          relationType: '注册设备',
          accountStatus: '正常',
          activeDays7d: 6,
          rechargeUsd: 340,
          lastLoginAt: '2026-12-11 09:20:00',
          activeIn30d: true
        }
      ]
    }
  };

  function buildRoomCoverSvg(accentA, accentB, title, badgeText) {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <defs>
          <linearGradient id="g-${accentA.slice(1)}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${accentA}"/>
            <stop offset="100%" stop-color="${accentB}"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" fill="url(#g-${accentA.slice(1)})"/>
        <circle cx="96" cy="24" r="28" fill="rgba(255,255,255,0.12)"/>
        <circle cx="24" cy="96" r="22" fill="rgba(255,255,255,0.1)"/>
        <rect x="10" y="10" width="44" height="18" rx="4" fill="rgba(0,0,0,0.35)"/>
        <text x="32" y="22" text-anchor="middle" fill="#FFFFFF" font-size="9.5" font-weight="700" font-family="sans-serif">${badgeText}</text>
        <text x="12" y="92" fill="#FFFFFF" font-size="11.5" font-weight="700" font-family="sans-serif">${title}</text>
        <text x="12" y="107" fill="rgba(255,255,255,0.8)" font-size="9" font-family="sans-serif">MEYKO LIVE</text>
      </svg>
    `;
  }

  /* =========================================================================
     TAB 1: 5 Pre-Populated Pending Tickets
     ========================================================================= */
  const pendingTickets = [
    // Case 1: 高危红线 + 临近超时 (>18h)
    {
      ticketId: 'RP202612110001',
      targetType: 'room',
      targetId: 'RM_88201',
      targetName: 'Arab Night Debate',
      hostUid: '8041209',
      hostNickname: 'Karim_Talk',
      liveStatus: '开房中',
      liveDot: 'green',
      region: '约旦 (JO)',
      registeredAt: '2026-10-14',
      rechargeUsd: 85,
      deviceId: 'ios_6f40b19d83e27a45c190f82d3b7e61a5',
      primaryReason: '宗教政治敏感 / 仇恨言论',
      reasonDistribution: [
        { reason: '宗教政治敏感 / 仇恨言论', count: 5 },
        { reason: '辱骂骚扰 / 人身攻击', count: 1 },
        { reason: '其他违反服务条款', count: 1 }
      ],
      uniqueDeviceCount: 5,
      totalReportCount: 7,
      waitHours: 20.5,
      firstReportAt: '2026-12-10 15:08',
      latestReportAt: '2026-12-11 11:12',
      priorOffenses: [
        {
          date: '2026-11-28',
          action: '仅警告',
          reason: '辱骂骚扰 / 人身攻击',
          note: '房内辩论言辞过激，下发站内信合规提醒'
        }
      ],
      evidence: {
        capturedAt: '2026-12-10 15:08:42',
        roomTitle: 'Arab Night Debate',
        roomNotice: 'Tonight topic: Radical regional political commentary & sectarian debate',
        coverSvg: buildRoomCoverSvg('#3949AB', '#1E2A78', 'Arab Debate', 'LIVE'),
        onMicUsers: [
          { seat: 'Seat 1 (HOST)', uid: '8041209', nickname: 'Karim_Talk', isHost: true },
          { seat: 'Seat 2', uid: '80519022', nickname: 'Rami_JO', isHost: false },
          { seat: 'Seat 3', uid: '80673310', nickname: 'Saeed_Live', isHost: false },
          { seat: 'Seat 4', uid: '80721045', nickname: 'Omar_K', isHost: false },
          { seat: 'Seat 5', uid: '80804192', nickname: 'Tarek_Voice', isHost: false }
        ]
      },
      reporters: [
        { uid: '80501293', deviceId: 'and_8e04f31b76c29d50a148e72b39c5a0d1', reason: '宗教政治敏感 / 仇恨言论', note: '房主在麦上持续发表宗教仇恨与敏感政治煽动言论', submittedAt: '2026-12-10 15:08' },
        { uid: '80619044', deviceId: 'ios_9c25d81a4e736b02f184a53c90e2d4b8', reason: '宗教政治敏感 / 仇恨言论', note: '房间公告和公屏存在明显教派仇恨内容', submittedAt: '2026-12-10 16:40' },
        { uid: '80448021', deviceId: 'ios_3d84b06f91c25e73a418d90b6f3e25c1', reason: '宗教政治敏感 / 仇恨言论', note: '多人反馈仍不停止，请尽快关房处理', submittedAt: '2026-12-10 19:22' },
        { uid: '80448099', deviceId: 'ios_3d84b06f91c25e73a418d90b6f3e25c1', reason: '辱骂骚扰 / 人身攻击', note: '补充反馈：房主踢出劝阻听众并辱骂', submittedAt: '2026-12-10 19:28' },
        { uid: '80310592', deviceId: 'ios_5c90a41e73b28f64d105e82c4a9f37d2', reason: '宗教政治敏感 / 仇恨言论', note: '严重违反社区宗教与政治敏感规范', submittedAt: '2026-12-11 08:15' },
        { uid: '80392418', deviceId: 'and_0f83b24d61a95c72e308d41f9b6a52c8', reason: '宗教政治敏感 / 仇恨言论', note: '房间持续开播超过 18 小时仍未处置', submittedAt: '2026-12-11 10:50' },
        { uid: '80392420', deviceId: 'and_0f83b24d61a95c72e308d41f9b6a52c8', reason: '其他违反服务条款', note: '房主在麦上继续煽动群体对立言论', submittedAt: '2026-12-11 11:12' }
      ]
    },

    // Case 2: 高危红线 + 防误伤预警演示
    {
      ticketId: 'RP202612110005',
      targetType: 'user',
      targetId: '80512764',
      targetName: 'Emre_Istanbul',
      hostUid: null,
      hostNickname: null,
      liveStatus: '在麦位中',
      liveDot: 'blue',
      region: '土耳其 (TR)',
      registeredAt: '2026-11-02',
      rechargeUsd: 120,
      deviceId: 'and_7c31f08b92a14e65c8d03f219a04b5e2',
      primaryReason: '色情低俗内容',
      reasonDistribution: [{ reason: '色情低俗内容', count: 3 }],
      uniqueDeviceCount: 3,
      totalReportCount: 3,
      waitHours: 3.2,
      firstReportAt: '2026-12-11 08:26',
      latestReportAt: '2026-12-11 10:48',
      priorOffenses: [],
      evidence: {
        capturedAt: '2026-12-11 08:26:15',
        avatarInitials: 'EI',
        nickname: 'Emre_Istanbul',
        bio: 'DM me for private adult voice show tonight · 18+ explicit content',
        region: '土耳其 (TR) · Turkish / English'
      },
      reporters: [
        { uid: '80583210', deviceId: 'and_3a91e64f2c807b15e4d29a08f13c7b40', reason: '色情低俗内容', note: '个人主页简介及头像存在明显色情低俗暗示', submittedAt: '2026-12-11 08:26' },
        { uid: '80477125', deviceId: 'ios_7a13e95f02c48d61b379a40e5f2c81b6', reason: '色情低俗内容', note: '上麦后发表低俗性暗示内容，影响房内体验', submittedAt: '2026-12-11 09:42' },
        { uid: '80551908', deviceId: 'and_2e71d93a58c40f62b194e35a7d8c10f4', reason: '色情低俗内容', note: '私信发送色情引导文字，请尽快处理', submittedAt: '2026-12-11 10:48' }
      ]
    },

    // Case 3: 单机切小号恶意刷举报演示
    {
      ticketId: 'RP202612110009',
      targetType: 'room',
      targetId: 'RM_66510',
      targetName: 'Riyadh VIP Lounge',
      hostUid: '80241930',
      hostNickname: 'Tariq_Riyadh',
      liveStatus: '开房中',
      liveDot: 'green',
      region: '沙特 (SA)',
      registeredAt: '2026-08-22',
      rechargeUsd: 1500,
      deviceId: 'ios_4d18a93f7c2b81e06a55f204e8b79c2a',
      primaryReason: '辱骂骚扰 / 人身攻击',
      reasonDistribution: [{ reason: '辱骂骚扰 / 人身攻击', count: 6 }],
      uniqueDeviceCount: 1,
      totalReportCount: 6,
      waitHours: 2.4,
      firstReportAt: '2026-12-11 09:14',
      latestReportAt: '2026-12-11 09:31',
      priorOffenses: [],
      evidence: {
        capturedAt: '2026-12-11 09:14:09',
        roomTitle: 'Riyadh VIP Lounge',
        roomNotice: 'Welcome to Riyadh VIP Lounge! Arabic Oud music, polite chat & friendly Coins gifting only.',
        coverSvg: buildRoomCoverSvg('#009A29', '#0E42D2', 'Riyadh VIP', 'HOT'),
        onMicUsers: [
          { seat: 'Seat 1 (HOST)', uid: '80241930', nickname: 'Tariq_Riyadh', isHost: true },
          { seat: 'Seat 2', uid: '80448021', nickname: 'Rana_Riyadh', isHost: false },
          { seat: 'Seat 3', uid: '80289014', nickname: 'Sawsan_Muscat', isHost: false }
        ]
      },
      reporters: [
        { uid: '80991411', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '房主骂人快封了', submittedAt: '2026-12-11 09:14' },
        { uid: '80991412', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '态度恶劣辱骂听众', submittedAt: '2026-12-11 09:17' },
        { uid: '80991413', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '封禁这个房间', submittedAt: '2026-12-11 09:20' },
        { uid: '80991414', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '人身攻击赶快关房', submittedAt: '2026-12-11 09:23' },
        { uid: '80991415', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '房主恶意辱骂', submittedAt: '2026-12-11 09:27' },
        { uid: '80991416', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '强烈要求封禁房主', submittedAt: '2026-12-11 09:31' }
      ]
    },

    // Case 4: 私信诈骗售卖低价金币 (Coins only)
    {
      ticketId: 'RP202612110012',
      targetType: 'message',
      targetId: '80991402',
      targetName: 'VIP_Coins_Seller',
      hostUid: null,
      hostNickname: null,
      liveStatus: '离线',
      liveDot: 'gray',
      region: '土耳其 (TR)',
      registeredAt: '2026-11-28',
      rechargeUsd: 0,
      deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b',
      primaryReason: '诈骗 / 诱导私下交易',
      reasonDistribution: [
        { reason: '诈骗 / 诱导私下交易', count: 3 },
        { reason: '广告引流 / 刷屏炸房', count: 1 }
      ],
      uniqueDeviceCount: 4,
      totalReportCount: 4,
      waitHours: 5.8,
      firstReportAt: '2026-12-11 05:49',
      latestReportAt: '2026-12-11 10:15',
      priorOffenses: [
        {
          date: '2026-12-06',
          action: '禁私信 24小时',
          reason: '广告引流 / 刷屏炸房',
          note: '批量私信群发低价金币站外代充广告'
        },
        {
          date: '2026-11-30',
          action: '仅警告',
          reason: '诈骗 / 诱导私下交易',
          note: '公屏留 WhatsApp 号码兜售 Coins，首次站内信警告'
        }
      ],
      evidence: {
        capturedAt: '2026-12-11 05:49:18',
        channelLabel: '私信对话上下文快照',
        messages: [
          {
            sender: 'VIP_Coins_Seller',
            uid: '80991402',
            time: '05:43:12',
            text: 'Salam! I saw you gifting in Riyadh room. Official store Coins are too expensive.',
            trNote: '译文：你好！看到你在利雅得房送礼，官方商城金币太贵了。',
            isReported: false
          },
          {
            sender: 'Karim_Alex',
            uid: '80638912',
            time: '05:44:05',
            text: 'Who are you? Do you work for Meyko?',
            trNote: '译文：你是谁？你是 Meyko 官方人员吗？',
            isReported: false
          },
          {
            sender: 'VIP_Coins_Seller',
            uid: '80991402',
            time: '05:45:21',
            text: '100,000 Coins = $20 ONLY! شحن كوينز ميكا بسعر رخيص خارج التطبيق — add WhatsApp +90-555-0192 & send USDT now!',
            trNote: '译文：10 万金币仅需 $20！站外超低价充值 Meyko 金币 — 立刻加 WhatsApp 转 USDT！',
            isReported: true
          },
          {
            sender: 'VIP_Coins_Seller',
            uid: '80991402',
            time: '05:45:49',
            text: 'Fast delivery in 2 minutes, no official fee. Hurry up!',
            trNote: '译文：2 分钟到账，免官方手续费，抓紧下单！',
            isReported: false
          },
          {
            sender: 'Karim_Alex',
            uid: '80638912',
            time: '05:46:30',
            text: 'This is a scam. I am reporting your account right now.',
            trNote: '译文：这是诈骗，我现在就举报你的账号。',
            isReported: false
          }
        ]
      },
      reporters: [
        { uid: '80638912', deviceId: 'and_9b15e42c83f70a61d294b50e8c3a76f9', reason: '诈骗 / 诱导私下交易', note: '私信兜售低价 Coins 并诱导加 WhatsApp 转账', submittedAt: '2026-12-11 05:49' },
        { uid: '80419283', deviceId: 'and_7f29a85d41c06e32b918f40a2d7c65e3', reason: '诈骗 / 诱导私下交易', note: '冒充低价金币代理骗取转账', submittedAt: '2026-12-11 07:32' },
        { uid: '80289014', deviceId: 'ios_1e62c74a90b53d81f240e91c7a5b38d0', reason: '诈骗 / 诱导私下交易', note: '收到同样的话术诱导购买站外低价金币', submittedAt: '2026-12-11 09:04' },
        { uid: '80194822', deviceId: 'ios_0a48f92c63d17e50b824a19f5c3d82e7', reason: '广告引流 / 刷屏炸房', note: '刚进语聊房就给我发私信打金币代充广告', submittedAt: '2026-12-11 10:15' }
      ]
    },

    // Case 5: 超 30 天未活跃 / 无效设备防呆演示
    {
      ticketId: 'RP202612110015',
      targetType: 'user',
      targetId: '80664201',
      targetName: 'Layla_Cairo',
      hostUid: null,
      hostNickname: null,
      liveStatus: '离线',
      liveDot: 'gray',
      region: '埃及 (EG)',
      registeredAt: '2026-09-18',
      rechargeUsd: 15,
      deviceId: 'INVALID_EMPTY',
      primaryReason: '广告引流 / 刷屏炸房',
      reasonDistribution: [{ reason: '广告引流 / 刷屏炸房', count: 2 }],
      uniqueDeviceCount: 2,
      totalReportCount: 2,
      waitHours: 4.1,
      firstReportAt: '2026-12-11 07:32',
      latestReportAt: '2026-12-11 09:50',
      priorOffenses: [],
      evidence: {
        capturedAt: '2026-12-11 07:32:04',
        avatarInitials: 'LC',
        nickname: 'Layla_Cairo',
        bio: 'Join our external Telegram channel @cairo_free_coins for daily promo codes!',
        region: '埃及 (EG) · Arabic / English'
      },
      reporters: [
        { uid: '80814509', deviceId: 'and_1d58a72c49f03e81b625c90d4a1e8f77', reason: '广告引流 / 刷屏炸房', note: '个人主页长期挂站外 Telegram 引流广告链接', submittedAt: '2026-12-11 07:32' },
        { uid: '80420911', deviceId: 'ios_6f40b19d83e27a45c190f82d3b7e61a5', reason: '广告引流 / 刷屏炸房', note: '主页简介引导下载其他竞品 App', submittedAt: '2026-12-11 09:50' }
      ]
    }
  ];

  /* =========================================================================
     TAB 2: 3 Pre-Populated Processed Records
     ========================================================================= */
  const processedTickets = [
    {
      ticketId: 'RP202612100088',
      targetType: 'user',
      targetId: '80378219',
      targetName: 'Fahad_Dubai',
      hostUid: null,
      hostNickname: null,
      liveStatus: '已封禁',
      liveDot: 'red',
      region: '阿联酋 (AE)',
      registeredAt: '2026-11-04',
      rechargeUsd: 460,
      deviceId: 'ios_8a02e54d19f73b21c60e4a9812d7f04c',
      primaryReason: '诈骗 / 诱导私下交易',
      reasonDistribution: [{ reason: '诈骗 / 诱导私下交易', count: 2 }],
      uniqueDeviceCount: 2,
      totalReportCount: 2,
      firstReportAt: '2026-12-10 19:02',
      latestReportAt: '2026-12-10 20:14',
      priorOffenses: [
        { date: '2026-12-02', action: '仅警告', reason: '诈骗 / 诱导私下交易', note: '站外兜售低价 Coins 首次站内信警告' }
      ],
      evidence: {
        capturedAt: '2026-12-10 19:02:11',
        avatarInitials: 'FD',
        nickname: 'Fahad_Dubai',
        bio: 'Cheap Meyko Coins 50% OFF · Telegram @fahad_coins_vip for instant top-up',
        region: '阿联酋 (AE)'
      },
      reporters: [
        { uid: '80241930', deviceId: 'ios_4d18a93f7c2b81e06a55f204e8b79c2a', reason: '诈骗 / 诱导私下交易', note: '诱导添加站外 Telegram 购买低价 Coins，收款后拉黑诈骗', submittedAt: '2026-12-10 19:02' },
        { uid: '80448021', deviceId: 'ios_3d84b06f91c25e73a418d90b6f3e25c1', reason: '诈骗 / 诱导私下交易', note: '私信兜售站外低价 Coins，疑似钓鱼诈骗账号', submittedAt: '2026-12-10 20:14' }
      ],
      disposition: {
        resultCategory: 'punished',
        conclusionCode: 'account_ban',
        summaryText: '永久封号 + 连带封设备',
        standardReason: '诈骗 / 诱导私下交易',
        deviceBanned: true,
        resetProfile: false,
        internalNote: '核实通过站外渠道低价兜售 Coins 实施诈骗，执行永久封号并连带封禁设备 ios_8a02...f04c',
        operator: '陈默 (Risk_Chen)',
        processedAt: '2026-12-10 21:18',
        recheckLogs: []
      }
    },

    {
      ticketId: 'RP202612100074',
      targetType: 'room',
      targetId: 'RM_55120',
      targetName: 'Promo_Night_TR',
      hostUid: '80882011',
      hostNickname: 'Promo_Host_TR',
      liveStatus: '离线',
      liveDot: 'gray',
      region: '土耳其 (TR)',
      registeredAt: '2026-11-19',
      rechargeUsd: 20,
      deviceId: 'and_4b62c18e90d35a74f219b80c6e4d29a3',
      primaryReason: '广告引流 / 刷屏炸房',
      reasonDistribution: [{ reason: '广告引流 / 刷屏炸房', count: 5 }],
      uniqueDeviceCount: 4,
      totalReportCount: 5,
      firstReportAt: '2026-12-10 16:30',
      latestReportAt: '2026-12-10 18:10',
      priorOffenses: [],
      evidence: {
        capturedAt: '2026-12-10 16:30:22',
        roomTitle: 'Promo_Night_TR',
        roomNotice: 'Free Coins bonus link in bio — external agency recruitment group!',
        coverSvg: buildRoomCoverSvg('#D25F00', '#9A3412', 'Promo TR', 'CLOSED'),
        onMicUsers: [
          { seat: 'Seat 1 (HOST)', uid: '80882011', nickname: 'Promo_Host_TR', isHost: true },
          { seat: 'Seat 2', uid: '80875402', nickname: 'Promo_Helper', isHost: false }
        ]
      },
      reporters: [
        { uid: '80583210', deviceId: 'and_3a91e64f2c807b15e4d29a08f13c7b40', reason: '广告引流 / 刷屏炸房', note: '一直在公屏刷站外导流链接', submittedAt: '2026-12-10 16:30' },
        { uid: '80477125', deviceId: 'ios_7a13e95f02c48d61b379a40e5f2c81b6', reason: '广告引流 / 刷屏炸房', note: '房间公告发第三方拉人广告', submittedAt: '2026-12-10 17:02' },
        { uid: '80551908', deviceId: 'and_2e71d93a58c40f62b194e35a7d8c10f4', reason: '广告引流 / 刷屏炸房', note: '恶意炸房广告影响正常用户', submittedAt: '2026-12-10 17:44' },
        { uid: '80619044', deviceId: 'ios_9c25d81a4e736b02f184a53c90e2d4b8', reason: '广告引流 / 刷屏炸房', note: '持续刷屏拉人去外部群', submittedAt: '2026-12-10 18:10' }
      ],
      disposition: {
        resultCategory: 'punished',
        conclusionCode: 'room_action',
        summaryText: '强制关房 + 房主禁上麦 7 天',
        standardReason: '广告引流 / 刷屏炸房',
        deviceBanned: false,
        resetProfile: true,
        internalNote: '房名及公告持续发布站外导流群号，已强制关房、重置房名并对房主禁上麦 7 天',
        operator: '林静 (Risk_Lin)',
        processedAt: '2026-12-10 18:45',
        recheckLogs: []
      }
    },

    {
      ticketId: 'RP202612100061',
      targetType: 'user',
      targetId: '80742918',
      targetName: 'Noor_Jeddah',
      hostUid: null,
      hostNickname: null,
      liveStatus: '在线',
      liveDot: 'green',
      region: '沙特 (SA)',
      registeredAt: '2026-09-10',
      rechargeUsd: 340,
      deviceId: 'ios_2b74c90e18a53f61d049b21e6c5a18d3',
      primaryReason: '辱骂骚扰 / 人身攻击',
      reasonDistribution: [{ reason: '辱骂骚扰 / 人身攻击', count: 5 }],
      uniqueDeviceCount: 1,
      totalReportCount: 5,
      firstReportAt: '2026-12-10 14:10',
      latestReportAt: '2026-12-10 14:26',
      priorOffenses: [],
      evidence: {
        capturedAt: '2026-12-10 14:10:05',
        avatarInitials: 'NJ',
        nickname: 'Noor_Jeddah',
        bio: 'Love singing & chatting with friends from Jeddah.',
        region: '沙特 (SA)'
      },
      reporters: [
        { uid: '80991201', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '她骂人快封号', submittedAt: '2026-12-10 14:10' },
        { uid: '80991202', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '辱骂他人', submittedAt: '2026-12-10 14:14' },
        { uid: '80991203', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '快封掉这个号', submittedAt: '2026-12-10 14:18' },
        { uid: '80991204', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '人身攻击', submittedAt: '2026-12-10 14:22' },
        { uid: '80991205', deviceId: 'and_9f86c201b7e45a90d3124c88712a3e1b', reason: '辱骂骚扰 / 人身攻击', note: '恶意骚扰', submittedAt: '2026-12-10 14:26' }
      ],
      disposition: {
        resultCategory: 'dismissed',
        conclusionCode: 'dismiss',
        summaryText: '未违规驳回',
        standardReason: '—',
        deviceBanned: false,
        resetProfile: false,
        internalNote: '同设备切 5 个小号恶意诬告，已核查上下文无违规',
        operator: '风控运营',
        processedAt: '2026-12-10 15:22',
        recheckLogs: []
      }
    }
  ];

  window.MeykoReportData = {
    BASE_NOW_STR,
    REPORT_REASONS,
    HIGH_RISK_SET,
    RESTRICT_TYPES,
    RESTRICT_DURATIONS,
    BAN_DURATIONS,
    kpiMetrics,
    devices,
    pendingTickets,
    processedTickets
  };
})();
