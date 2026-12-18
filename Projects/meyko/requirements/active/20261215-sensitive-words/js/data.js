/* Meyko MVP Admin — Sensitive Words & Intercept Logs Mock Data (Region MVP, Coins Only) */
window.MEYKO_SW_DATA = (function () {
  // Mirrors TAPD [后台]语音房看板「大区主配置看板」
  const REGIONS = [
    {
      code: 'ID_REGION',
      name: '印尼区',
      timezone: 'UTC+7',
      isDefault: false,
      status: 'enabled'
    },
    {
      code: 'EN_REGION',
      name: '英语区',
      timezone: 'UTC+8',
      isDefault: true,
      status: 'enabled'
    }
  ];

  // Read-only scene display labels for intercept logs (all 6 UGC entries share the same region dict)
  const SCENE_LABELS = {
    nickname: '用户昵称',
    bio: '个人简介',
    room_name: '房间名称',
    room_notice: '房间公告',
    public_chat: '房内公屏',
    private_chat: 'IM 私聊'
  };

  const INITIAL_WORDS = [
    { id: 'SW10001', word: 'whatsapp', regions: ['GLOBAL'], status: 'enabled', operator: '林敏', updatedAt: '2026-12-18 14:20:08' },
    { id: 'SW10002', word: 'telegram', regions: ['GLOBAL'], status: 'enabled', operator: '林敏', updatedAt: '2026-12-18 14:18:40' },
    { id: 'SW10003', word: 'slot', regions: ['ID_REGION'], status: 'enabled', operator: '陈浩', updatedAt: '2026-12-18 13:52:10' },
    { id: 'SW10004', word: 'slot gacor', regions: ['ID_REGION'], status: 'enabled', operator: '陈浩', updatedAt: '2026-12-18 13:50:32' },
    { id: 'SW10005', word: 'judi online', regions: ['ID_REGION'], status: 'enabled', operator: '陈浩', updatedAt: '2026-12-18 13:48:11' },
    { id: 'SW10006', word: 'cheap coins', regions: ['GLOBAL'], status: 'enabled', operator: '林敏', updatedAt: '2026-12-18 12:15:19' },
    { id: 'SW10007', word: 'gcash topup', regions: ['EN_REGION'], status: 'enabled', operator: '林敏', updatedAt: '2026-12-18 11:40:05' },
    { id: 'SW10008', word: 'topup dana', regions: ['ID_REGION'], status: 'enabled', operator: '林敏', updatedAt: '2026-12-18 11:12:44' },
    { id: 'SW10009', word: 'asshole', regions: ['GLOBAL'], status: 'enabled', operator: '周琪', updatedAt: '2026-12-18 10:30:12' },
    { id: 'SW10010', word: 'nude', regions: ['GLOBAL'], status: 'enabled', operator: '林敏', updatedAt: '2026-12-18 09:14:55' },
    { id: 'SW10011', word: 'goblok', regions: ['ID_REGION'], status: 'enabled', operator: '周琪', updatedAt: '2026-12-17 21:08:30' },
    { id: 'SW10012', word: 'putangina', regions: ['EN_REGION'], status: 'enabled', operator: '周琪', updatedAt: '2026-12-17 19:22:18' },
    { id: 'SW10013', word: 'bokep', regions: ['ID_REGION'], status: 'enabled', operator: '林敏', updatedAt: '2026-12-17 18:03:49' },
    { id: 'SW10014', word: 'bobo', regions: ['EN_REGION'], status: 'enabled', operator: '周琪', updatedAt: '2026-12-17 17:41:09' },
    { id: 'SW10015', word: 'meyko_admin', regions: ['GLOBAL'], status: 'enabled', operator: '陈浩', updatedAt: '2026-12-17 15:00:00' },
    { id: 'SW10016', word: 'meyko_official', regions: ['GLOBAL'], status: 'enabled', operator: '陈浩', updatedAt: '2026-12-17 14:58:22' },
    { id: 'SW10017', word: 'free gift', regions: ['ID_REGION', 'EN_REGION'], status: 'disabled', operator: '周琪', updatedAt: '2026-12-18 09:12:41' },
    { id: 'SW10018', word: 'underage meet', regions: ['GLOBAL'], status: 'enabled', operator: '陈浩', updatedAt: '2026-12-16 14:20:15' },
    { id: 'SW10019', word: 'anak bawah umur', regions: ['ID_REGION'], status: 'enabled', operator: '陈浩', updatedAt: '2026-12-16 14:22:00' }
  ];

  const INITIAL_LOGS = [
    {
      logId: 'HL20261218012',
      hitTime: '2026-12-18 14:42:18',
      timezone: 'UTC+7',
      uid: '8842109',
      nickname: 'PromoSlot_PH',
      userRegion: 'EN_REGION',
      targetRegion: 'ID_REGION',
      effectiveRegions: ['GLOBAL', 'ID_REGION', 'EN_REGION'],
      deviceId: 'AND-98A4F1C20E7B',
      scene: 'public_chat',
      roomId: '4350032',
      rawText: 'Join s.l.o.t gacor maxwin! Chat w.h.a.t.s.a.p.p +62812xxx now!',
      matchedWordIds: ['SW10004', 'SW10001']
    },
    {
      logId: 'HL20261218011',
      hitTime: '2026-12-18 14:19:04',
      timezone: 'UTC+7',
      uid: '8839412',
      nickname: 'Agent_SG88',
      userRegion: 'EN_REGION',
      targetRegion: 'ID_REGION',
      effectiveRegions: ['GLOBAL', 'EN_REGION', 'ID_REGION'],
      deviceId: 'AND-44D2C91B77A1',
      scene: 'private_chat',
      roomId: '',
      rawText: 'Halo kak, mau j.u.d.i online aman? Bisa topup dana langsung!',
      matchedWordIds: ['SW10005', 'SW10008']
    },
    {
      logId: 'HL20261218010',
      hitTime: '2026-12-18 13:55:50',
      timezone: 'UTC+7',
      uid: '8851003',
      nickname: 'User_9021',
      userRegion: 'ID_REGION',
      targetRegion: 'ID_REGION',
      effectiveRegions: ['GLOBAL', 'ID_REGION'],
      deviceId: 'AND-71C0B822D319',
      scene: 'nickname',
      roomId: '',
      rawText: 'meyko_official_99',
      matchedWordIds: ['SW10016']
    },
    {
      logId: 'HL20261218009',
      hitTime: '2026-12-18 13:28:12',
      timezone: 'UTC+7',
      uid: '8819204',
      nickname: 'Rizky_JKT',
      userRegion: 'ID_REGION',
      targetRegion: 'ID_REGION',
      effectiveRegions: ['GLOBAL', 'ID_REGION'],
      deviceId: 'AND-55F8E219A04C',
      scene: 'room_notice',
      roomId: '4350188',
      rawText: 'Selamat datang! Main slot setiap malam, join t.e.l.e.g.r.a.m grup kami.',
      matchedWordIds: ['SW10002', 'SW10003']
    },
    {
      logId: 'HL20261218008',
      hitTime: '2026-12-18 12:47:43',
      timezone: 'UTC+8',
      uid: '8840775',
      nickname: 'Marco_MNL',
      userRegion: 'EN_REGION',
      targetRegion: 'EN_REGION',
      effectiveRegions: ['GLOBAL', 'EN_REGION'],
      deviceId: 'AND-82B19F3C44E0',
      scene: 'private_chat',
      roomId: '',
      rawText: 'Need cheap coins? Fast gcash topup 24/7 DM me!',
      matchedWordIds: ['SW10006', 'SW10007']
    },
    {
      logId: 'HL20261218006',
      hitTime: '2026-12-18 11:35:36',
      timezone: 'UTC+7',
      uid: '8849021',
      nickname: 'Dimas_BDG',
      userRegion: 'ID_REGION',
      targetRegion: 'ID_REGION',
      effectiveRegions: ['GLOBAL', 'ID_REGION'],
      deviceId: 'AND-63E4A109C7D5',
      scene: 'public_chat',
      roomId: '4350019',
      rawText: 'Turun mic aja lu goblok banget!',
      matchedWordIds: ['SW10011']
    },
    {
      logId: 'HL20261218007',
      hitTime: '2026-12-18 12:11:09',
      timezone: 'UTC+8',
      uid: '8827610',
      nickname: 'Kenji_CEB',
      userRegion: 'EN_REGION',
      targetRegion: 'EN_REGION',
      effectiveRegions: ['GLOBAL', 'EN_REGION'],
      deviceId: 'IOS-19A0D44B88F2',
      scene: 'public_chat',
      roomId: '4350205',
      rawText: 'Ang bobo mo naman sa mic, bumaba ka na!',
      matchedWordIds: ['SW10014']
    },
    {
      logId: 'HL20261218005',
      hitTime: '2026-12-18 10:52:12',
      timezone: 'UTC+7',
      uid: '8831508',
      nickname: 'Budi_SBY',
      userRegion: 'ID_REGION',
      targetRegion: 'ID_REGION',
      effectiveRegions: ['GLOBAL', 'ID_REGION'],
      deviceId: 'AND-30D9E88F12B4',
      scene: 'room_name',
      roomId: '4350311',
      rawText: 'Room Nonton B.o.k.e.p 18+',
      matchedWordIds: ['SW10013']
    },
    {
      logId: 'HL20261218004',
      hitTime: '2026-12-18 09:18:55',
      timezone: 'UTC+8',
      uid: '8814092',
      nickname: 'Jake_PH',
      userRegion: 'EN_REGION',
      targetRegion: 'EN_REGION',
      effectiveRegions: ['GLOBAL', 'EN_REGION'],
      deviceId: 'IOS-91C7B33D02A8',
      scene: 'private_chat',
      roomId: '',
      rawText: 'Send nude pics and I will gift you 5000 Coins',
      matchedWordIds: ['SW10010']
    },
    {
      logId: 'HL20261218003',
      hitTime: '2026-12-18 08:11:03',
      timezone: 'UTC+8',
      uid: '8838820',
      nickname: 'Bea_MNL',
      userRegion: 'EN_REGION',
      targetRegion: 'EN_REGION',
      effectiveRegions: ['GLOBAL', 'EN_REGION'],
      deviceId: 'IOS-70A8F12B55C3',
      scene: 'public_chat',
      roomId: '4350205',
      rawText: 'Join mic for free gift party tonight!',
      matchedWordIds: ['SW10017']
    },
    {
      logId: 'HL20261217019',
      hitTime: '2026-12-17 22:41:29',
      timezone: 'UTC+8',
      uid: '8842109',
      nickname: 'PromoSlot_PH',
      userRegion: 'EN_REGION',
      targetRegion: 'EN_REGION',
      effectiveRegions: ['GLOBAL', 'EN_REGION'],
      deviceId: 'AND-98A4F1C20E7B',
      scene: 'public_chat',
      roomId: '4350205',
      rawText: 'Putangina mo bakit mo ko binaba sa mic!',
      matchedWordIds: ['SW10012']
    },
    {
      logId: 'HL20261217018',
      hitTime: '2026-12-17 20:14:06',
      timezone: 'UTC+7',
      uid: '8829944',
      nickname: 'Agus_MDN',
      userRegion: 'ID_REGION',
      targetRegion: 'ID_REGION',
      effectiveRegions: ['GLOBAL', 'ID_REGION'],
      deviceId: 'AND-40B5D77A31E9',
      scene: 'bio',
      roomId: '',
      rawText: 'Cari anak bawah umur buat ketemu malam ini',
      matchedWordIds: ['SW10019']
    }
  ];

  const DEVICE_ACCOUNTS = {
    'AND-98A4F1C20E7B': [
      { uid: '8842109', nickname: 'PromoSlot_PH', region: 'EN_REGION', status: '正常', lastActive: '2026-12-18 14:42:18' },
      { uid: '8850114', nickname: 'Guest_771', region: 'ID_REGION', status: '正常', lastActive: '2026-12-18 09:32:17' },
      { uid: '8810342', nickname: 'JudolBot_09', region: 'ID_REGION', status: '永久封禁', lastActive: '2026-12-15 19:20:00' }
    ]
  };

  // Demo sample rows for ADM04 (2 fields: word, regions)
  const SAMPLE_IMPORT_ROWS = [
    { word: 'maxwin', regions: ['ID_REGION'] },
    { word: 'whatsapp', regions: ['GLOBAL'] },
    { word: 'maya topup', regions: ['EN_REGION'] },
    { word: 'gago', regions: ['EN_REGION'] },
    { word: 'togel', regions: ['INVALID_REG'] }
  ];

  // Immutable matched-word snapshots for historical logs (sorted by word length desc)
  const wordById = Object.fromEntries(INITIAL_WORDS.map(w => [w.id, w]));
  INITIAL_LOGS.forEach(log => {
    log.matchedWords = log.matchedWordIds
      .map(id => wordById[id])
      .filter(Boolean)
      .sort((a, b) => b.word.length - a.word.length)
      .map(w => ({
        id: w.id,
        word: w.word,
        regions: [...w.regions]
      }));
  });

  return {
    REGIONS,
    SCENE_LABELS,
    INITIAL_WORDS,
    INITIAL_LOGS,
    DEVICE_ACCOUNTS,
    SAMPLE_IMPORT_ROWS
  };
})();
