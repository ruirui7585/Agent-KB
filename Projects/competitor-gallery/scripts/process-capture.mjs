#!/usr/bin/env node
/**
 * Laka 竞品录屏与截图全自动识别归档流水线（零外部 npm 依赖）
 *
 * 核心效果：
 * - 人工只需上传图片或录屏；
 * - 自动去状态栏噪点、按页面上/中/下区域加权识别「页面类型中文标签」「所属模块」「自动中文标题」与「UI 关键要素摘要」。
 */

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CAPTURE_ROOT = path.resolve(__dirname, '..');
const RECORDINGS_DIR = path.join(CAPTURE_ROOT, 'recordings');
const SESSIONS_DIR = path.join(CAPTURE_ROOT, 'sessions');
const TAG_CONFIG_FILE = path.join(CAPTURE_ROOT, 'tag-config.json');
const EXTRACT_PY = path.join(__dirname, 'extract-frames.py');
const STITCH_APPEND_PY = path.join(__dirname, 'stitch-append.py');
const PDF_TO_PNG_SWIFT = path.join(__dirname, 'pdf-to-long-png.swift');
const OCR_SWIFT = path.join(__dirname, 'ocr-vision.swift');

const VIDEO_EXTS = new Set(['.mov', '.mp4', '.m4v', '.webm']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const PDF_EXTS = new Set(['.pdf']);

export const COMPETITOR_LIST = [
  { id: 'unassigned', label: '选竞品' },
  { id: 'sugo', label: 'SUGO', re: /\bsugo\b/i },
  { id: 'yalla', label: 'Yalla', re: /\byalla\b/i },
  { id: 'soulchill', label: 'SoulChill', re: /soul\s*chill/i },
  { id: 'yoho', label: 'YoHo', re: /\byoho\b/i },
  { id: 'chamet', label: 'Chamet', re: /\bchamet\b/i },
  { id: 'timo', label: 'Timo', re: /\btimo\b/i },
  { id: 'starchat', label: 'StarChat', re: /star\s*chat/i },
  { id: 'mico', label: 'MICO', re: /\bmico\b/i },
  { id: 'bigo', label: 'BIGO', re: /\bbigo\b/i },
  { id: 'laka', label: 'Laka对照', re: /(laka|lakalaka|lakabms|salfa|艾远)/i },
  { id: 'other', label: '其他App' },
];

export const MODULE_LIST = [
  { id: 'voice-room', label: '语聊房与麦位' },
  { id: 'pk-battle', label: 'PK与榜单' },
  { id: 'vip-nobility', label: 'VIP与特权' },
  { id: 'pretty-id-honorship', label: '靓号与荣誉' },
  { id: 'gifts-events-recharge', label: '礼物/充值/活动' },
  { id: '1v1-match-chat', label: '1v1推荐与私聊' },
  { id: 'host-agency-supply', label: '主播与公会' },
  { id: 'profile-social-relations', label: '主页/动态/关系' },
];

// 直观中文页面类型标签（支持在页面卡片上一键点换）
export const PAGE_TYPE_LIST = [
  { id: 'home-recommend', label: '首页推荐', module: '1v1-match-chat', color: 'indigo' },
  { id: 'party-list', label: '房间列表', module: 'voice-room', color: 'blue' },
  { id: 'voice-room', label: '语音房内', module: 'voice-room', color: 'violet' },
  { id: 'room-modal', label: '房间弹窗/设置', module: 'voice-room', color: 'purple' },
  { id: 'pk-battle', label: 'PK与榜单', module: 'pk-battle', color: 'rose' },
  { id: 'vip-nobility', label: 'VIP与贵族', module: 'vip-nobility', color: 'amber' },
  { id: 'recharge-promo', label: '充值与活动', module: 'gifts-events-recharge', color: 'orange' },
  { id: 'gift-shop', label: '礼物与装扮', module: 'gifts-events-recharge', color: 'pink' },
  { id: 'pretty-level', label: '靓号/等级/勋章', module: 'pretty-id-honorship', color: 'cyan' },
  { id: 'im-chat', label: '消息与私聊', module: '1v1-match-chat', color: 'emerald' },
  { id: 'moment-feed', label: '动态广场', module: 'profile-social-relations', color: 'teal' },
  { id: 'profile-relation', label: '主页/CP/守护', module: 'profile-social-relations', color: 'sky' },
  { id: 'agency-host', label: '主播/公会中心', module: 'host-agency-supply', color: 'slate' },
  { id: 'admin-dashboard', label: '后台看板', module: 'host-agency-supply', color: 'stone' },
];

const DEFAULT_SUBTAGS_BY_TYPE = {
  'admin-dashboard': ['VIP看板', '充值看板', '房间看板', 'PK看板', '礼物看板', '主播/公会', '风控/审核', '活动配置'],
  'vip-nobility': ['权益规则', '购买/续费', '等级升级'],
  'pk-battle': ['1v1/团战', '榜单冲刺', '惩罚机制'],
  'recharge-promo': ['月累充', '首充礼包', '活动规则'],
  'voice-room': ['麦位管理', '房间设置', '锁房密码'],
};

export function loadTagConfig() {
  if (!fs.existsSync(TAG_CONFIG_FILE)) {
    const initial = {
      updatedAt: new Date().toISOString(),
      subTagsByPageType: DEFAULT_SUBTAGS_BY_TYPE,
    };
    fs.writeFileSync(TAG_CONFIG_FILE, `${JSON.stringify(initial, null, 2)}\n`, 'utf8');
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(TAG_CONFIG_FILE, 'utf8'));
    const merged = { ...DEFAULT_SUBTAGS_BY_TYPE };
    for (const [k, arr] of Object.entries(parsed.subTagsByPageType || {})) {
      merged[k] = Array.from(new Set([...(merged[k] || []), ...(Array.isArray(arr) ? arr : [])]));
    }
    return { updatedAt: parsed.updatedAt || new Date().toISOString(), subTagsByPageType: merged };
  } catch {
    return { updatedAt: new Date().toISOString(), subTagsByPageType: DEFAULT_SUBTAGS_BY_TYPE };
  }
}

export function saveTagConfig(config) {
  const payload = {
    updatedAt: new Date().toISOString(),
    subTagsByPageType: config.subTagsByPageType || DEFAULT_SUBTAGS_BY_TYPE,
  };
  fs.writeFileSync(TAG_CONFIG_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return payload;
}

function buildExecEnv() {
  const extra = ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'];
  const parts = (process.env.PATH || '').split(':').filter(Boolean);
  for (let i = extra.length - 1; i >= 0; i -= 1) {
    if (!parts.includes(extra[i])) parts.unshift(extra[i]);
  }
  return { ...process.env, PATH: parts.join(':') };
}

function toRelPosix(absPath) {
  return path.relative(CAPTURE_ROOT, absPath).split(path.sep).join('/');
}

function sha256Short(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(65536);
  let bytesRead = 0;
  do {
    bytesRead = fs.readSync(fd, buf, 0, buf.length, null);
    if (bytesRead > 0) hash.update(buf.subarray(0, bytesRead));
  } while (bytesRead > 0);
  fs.closeSync(fd);
  return hash.digest('hex').slice(0, 12);
}

function slugifyName(name) {
  const base = path.basename(name, path.extname(name));
  const cleaned = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'capture';
}

function detectImageSize(absPath) {
  try {
    const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', absPath], {
      encoding: 'utf8',
    });
    const wMatch = out.match(/pixelWidth:\s*(\d+)/);
    const hMatch = out.match(/pixelHeight:\s*(\d+)/);
    return {
      width: wMatch ? Number(wMatch[1]) : 0,
      height: hMatch ? Number(hMatch[1]) : 0,
    };
  } catch {
    return { width: 0, height: 0 };
  }
}

function guessCompetitor(fileName, ocrFullText) {
  const combined = `${fileName}\n${ocrFullText}`;
  for (const item of COMPETITOR_LIST) {
    if (item.re && item.re.test(combined)) return item.id;
  }
  return 'unassigned';
}

/**
 * 区域加权智能页面分类器：
 * - headerText 权重最高（×5），避免列表某个人名旁带一个小 VIP 徽章就把整个推荐页误判成 VIP 页；
 * - 支持识别横屏 PC 后台管理系统 / 运营看板截图并自动推荐子标签（如 VIP看板）。
 */
function classifyScreenPage(ocr, kind = 'frame', dims = { width: 0, height: 0 }) {
  const header = (ocr.headerLines || []).join('  ');
  const body = (ocr.bodyLines || []).join('\n');
  const footer = (ocr.footerLines || []).join('  ');
  const all = ocr.fullText || '';

  const hiCount = (body.match(/\bHi\b/g) || []).length;
  const isLandscape = dims.width > 0 && dims.height > 0 && dims.width > dims.height * 1.1;
  const topBlock = [...(ocr.headerLines || []), ...(ocr.bodyLines || []).slice(0, 12)].join('\n');
  const isFeishuOrDoc =
    /(飞书云文档|最近修改|流程图|活动页面组成|奖励领取|初始化状态|交互说明|统计周期|统一计算单位|需求背景|需求明细|板块\s+原型图|示意图\s+描述)/i.test(
      all
    );
  const isDedicatedAdminBms =
    /(salfa后台管理系统|lakalaka\s*管理系统|后台管理系统|后台礼物面板管理|后台封禁操作|后台看板详情)/i.test(
      topBlock
    );
  const adminMatches =
    all.match(
      /(后台管理系统|运营后台|管理后台|数据看板|查询|重置|导出|操作人|操作日志|创建时间|共\s*\d+\s*条|dashboard|lakabms|admin\.salfa|salfa\s*admin|user\/list|flow\/recharge)/gi
    ) || [];

  const rules = [
    {
      pageType: 'admin-dashboard',
      score:
        (isDedicatedAdminBms ? 18 : 0) +
        (!isFeishuOrDoc && isLandscape && adminMatches.length >= 1 ? 12 : 0) +
        (!isFeishuOrDoc && adminMatches.length >= 2 ? 14 : 0) +
        (/(后台管理系统|运营后台|管理后台|数据看板|bms|admin)/i.test(header) ? 10 : 0),
    },
    {
      pageType: 'pk-battle',
      score:
        (/(room\s*pk|房间\s*pk|pk\s*mode|pk\s*settings|pk玩法|weekly\s*star|glory\s*weekly|周星.*榜|gift\s*ranking|supporter\s*ranking)/i.test(
          topBlock
        )
          ? 16
          : 0) +
        (/\b(pk|battle|mvp|punish|ranking|leaderboard)\b/i.test(header) ? 12 : 0) +
        (/\b(room\s*pk|pk\s*mode|pk\s*settings|start\s*pk|1v1\s+2v2|4v4|8v8)\b/i.test(body) ? 10 : 0),
    },
    {
      pageType: 'home-recommend',
      score:
        (/(for\s*you|nearby|popular|discover|文聊首页|首页列表|lbs.*私密照)/i.test(topBlock) ? 16 : 0) +
        (hiCount >= 2 ? 10 : 0) +
        (/\bhome\b.*\bmoment\b.*\bparty\b/i.test(footer) && /\bfor\s*you\b/i.test(all) ? 8 : 0),
    },
    {
      pageType: 'vip-nobility',
      score:
        (!isDedicatedAdminBms && /\b(vip|svip|nobility|noble|privilege|贵族|特权)\b/i.test(header) ? 16 : 0) +
        (!isDedicatedAdminBms && /\b(mystery\s*person|kick\s*protection|block\s*follow|hide\s*online|open\s*vip|vip\s*[1-9])\b/i.test(body)
          ? 12
          : 0),
    },
    {
      pageType: 'recharge-promo',
      score:
        (/(月度?充值|累计充值|累充|第三方充值|代理充值|代充|币商列表|市商列表|首充礼包|7日签到|七日签到|每日签到|daily\s*check-?in|钻石激励任务|激励弹窗|recharge|top[\s-]*up|first\s*recharge|monthly\s*recharge)/i.test(
          topBlock
        )
          ? 16
          : 0) +
        (/(月度充值|累计充值|rechar[cg]e\s*re[wv]ards|monthly\s*recharge|daily\s*\/\s*weekly\s*\/\s*monthly)/i.test(
          all
        )
          ? 10
          : 0),
    },
    {
      pageType: 'gift-shop',
      score:
        (/(shop|mall|store|backpack|物品商城|幸运礼物|礼物连击|combo\s*session|jackpot.*礼物|礼物玩法)/i.test(
          topBlock
        )
          ? 16
          : 0) +
        (/\b(lucky\s*gift|gift\s*wall|send\s*gift)\b/i.test(header) ? 12 : 0),
    },
    {
      pageType: 'pretty-level',
      score:
        (!isDedicatedAdminBms &&
        /(pretty\s*id|unique\s*id|special\s*id|honorship|medals?|title\s*center|wealth\s*level|charm\s*level|靓号|勋章|称号|财富等级|魅力等级|二、等级)/i.test(
          topBlock
        )
          ? 16
          : 0),
    },
    {
      pageType: 'voice-room',
      score:
        (!isDedicatedAdminBms &&
        /(voice\s*room|room\s*id|online\s*users|语音房小游戏|麦位皮肤|房间背景|麦位计数器|房间卡片)/i.test(
          topBlock
        )
          ? 15
          : 0) +
        (/\b(seat\s*[1-9]|say\s*hi|joined\s*the\s*room)\b/i.test(body) ? 12 : 0),
    },
    {
      pageType: 'room-modal',
      score:
        (/\b(room\s*settings|lock\s*room|unlock\s*room)\b|锁房密码|房间设置弹窗/i.test(topBlock) ? 15 : 0),
    },
    {
      pageType: 'party-list',
      score: /\b(party|voice\s*chat|chat\s*rooms|explore\s*rooms)\b|房间列表/i.test(header) ? 14 : 0,
    },
    {
      pageType: 'im-chat',
      score:
        (/(messages?|chat|intimacy|inbox|私聊|私信|心愿礼物|聊天卡|通话卡|牵线|聊天框|一、通话|视频通话|音视频通话)/i.test(
          topBlock
        )
          ? 15
          : 0) +
        (/\b(intimacy\s*level|type\s*a\s*message|quick\s*reply)\b/i.test(body) ? 10 : 0),
    },
    {
      pageType: 'moment-feed',
      score: /(moments?|square|following\s*feed|动态模块|动态广场|动态列表)/i.test(topBlock) ? 15 : 0,
    },
    {
      pageType: 'profile-relation',
      score:
        (/(relationship|亲密关系|社交关系链|\bcp\b|guardian|个人主页|个人资料|my\s*profile|edit\s*profile)/i.test(
          topBlock
        )
          ? 15
          : 0) +
        (/\b(mine|me)\b/i.test(header) ? 10 : 0),
    },
    {
      pageType: 'agency-host',
      score:
        (/(agency|bd\s*center|host\s*center|guild|公会系统|公会长|收益中心|提现可见范围|withdraw)/i.test(
          topBlock
        )
          ? 15
          : 0),
    },
  ];

  rules.sort((a, b) => b.score - a.score);
  const best = rules[0] && rules[0].score >= 10 ? rules[0].pageType : '';
  const typeMeta = best ? PAGE_TYPE_LIST.find((p) => p.id === best) || null : null;

  // 提取干净可读的页面副标题（过滤浏览器控制横幅、问问豆包、表格表头及公司路径前缀）
  let subTitle = '';
  const candidateLines = [...(ocr.headerLines || []), ...(ocr.bodyLines || []).slice(0, 8)];
  for (const line of candidateLines) {
    if (/(自动测试软件正在控制|在“设置”中关闭|在"设置"中关闭|问问豆包|^板块\s+原型图|^模块\s+原型图|^示意图\s+描述$|^最近修改[:：])/i.test(line)) {
      continue;
    }
    if (line.includes('>') || line.includes('〉')) {
      const parts = line
        .split(/[>〉]/)
        .map((s) => s.replace(/\b(分享|编辑)\b.*$/g, '').trim())
        .filter((s) => s.length >= 2 && !/^广州艾远/.test(s));
      if (parts.length >= 2 && !/产品需求文档PRD/i.test(parts[parts.length - 1])) {
        subTitle = parts[parts.length - 1];
        break;
      }
      continue;
    }
    const clean = line
      .replace(/^[<>«»←×•·|\s]+/, '')
      .replace(/\|\s*最近修改.*$/g, '')
      .replace(/最近修改[:：].*$/g, '')
      .trim();
    if (clean.length >= 2 && clean.length <= 36 && /[A-Za-z\u4e00-\u9fa5\u0600-\u06FF]{2,}/.test(clean)) {
      subTitle = clean;
      break;
    }
  }

  const displayTitle = typeMeta
    ? subTitle
      ? `${typeMeta.label} · ${subTitle.slice(0, 20)}`
      : kind === 'stitched'
        ? `${typeMeta.label} · 完整长规则`
        : typeMeta.label
    : subTitle
      ? subTitle.slice(0, 24)
      : kind === 'stitched'
        ? '完整长规则'
        : '未分类页面';

  // 提取 3~5 个关键 UI 标签亮点，方便在详情抽屉一眼扫完页面构成
  const highlights = [];
  if (isFeishuOrDoc) {
    highlights.push('来源类型：飞书文档 / 原型规则截图');
  }
  if (ocr.headerLines?.length) {
    highlights.push(`顶栏：${ocr.headerLines.join(' / ').slice(0, 42)}`);
  }
  if (hiCount >= 2) highlights.push(`高频按钮：Hi 搭讪 (×${hiCount})`);
  if (/\bmerchant\b/i.test(all)) highlights.push('身份标：Merchant 币商');
  if (/\bfree\b/i.test(all)) highlights.push('免费钩子：FREE 权益提示');
  const priceMatches = all.match(/\b[\d,]+\s*(coins|diamonds|usd|\$|days|min)\b/gi);
  if (priceMatches?.length) {
    highlights.push(`数值规则：${Array.from(new Set(priceMatches)).slice(0, 3).join(' · ')}`);
  }
  if (ocr.footerLines?.length) {
    highlights.push(`底导/底栏：${ocr.footerLines.join(' / ').slice(0, 48)}`);
  }

  const enWords = `${typeMeta ? typeMeta.id : 'unclassified'} ${subTitle}`
    .replace(/[^A-Za-z0-9\s-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .slice(0, 4)
    .join('-')
    .toLowerCase();

  // 仅在有明确核心字段匹配时赋予受支持子标签，避免后台侧边栏菜单导致误打标；无支持时默认留空
  let subTag = '';
  if (typeMeta?.id === 'admin-dashboard') {
    if (/vip权益管理|vip\s*等级与套餐|vip\.privilege/i.test(topBlock)) subTag = 'VIP看板';
    else if (/流水记录|流水管理|交易事件|充值记录|充值统计/i.test(topBlock)) subTag = '充值看板';
    else if (/礼物资源配置|礼物\s*tab\s*配置|礼物面板配置|礼物玩法配置|礼物系统优化/i.test(topBlock)) subTag = '礼物看板';
    else if (/公会列表|公会管理.*公会长|公会工资/i.test(topBlock)) subTag = '主播/公会';
    else if (/账号与设备封禁|后台封禁操作|封禁原因|举报管理/i.test(topBlock)) subTag = '风控/审核';
    else if (/周星礼物活动周期|周星活动周期/i.test(topBlock)) subTag = '活动配置';
  } else if (typeMeta?.id === 'vip-nobility') {
    if (/rule|privilege|权益|说明/i.test(topBlock)) subTag = '权益规则';
    else if (/renew|upgrade|续费|升级/i.test(topBlock)) subTag = '等级升级';
  } else if (typeMeta?.id === 'pk-battle') {
    if (/房间pk|room\s*pk|1v1|2v2|4v4|8v8/i.test(topBlock)) subTag = '1v1/团战';
    else if (/weekly\s*star|周星|榜单/i.test(topBlock)) subTag = '榜单冲刺';
  } else if (typeMeta?.id === 'recharge-promo') {
    if (/月度?充值|monthly|月累充|累计充值/i.test(topBlock)) subTag = '月累充';
    else if (/first\s*recharge|首充礼包/i.test(topBlock)) subTag = '首充礼包';
    else if (/7日签到|七日签到|活动规则|daily\s*check-?in/i.test(topBlock)) subTag = '活动规则';
  } else if (typeMeta?.id === 'voice-room') {
    if (/麦位皮肤|房间背景|房间设置/i.test(topBlock)) subTag = '房间设置';
    else if (/锁房密码|lock\s*room/i.test(topBlock)) subTag = '锁房密码';
  } else if (typeMeta?.id === 'pretty-level') {
    if (/medals?|勋章/i.test(topBlock)) subTag = '勋章';
  }

  return {
    pageType: typeMeta ? typeMeta.id : '',
    pageTypeLabel: typeMeta ? typeMeta.label : '',
    subTag,
    module: typeMeta ? typeMeta.module : '',
    displayTitle,
    highlights,
    slug: enWords || (typeMeta ? typeMeta.id : 'page'),
  };
}

function runBatchOcr(imageAbsPaths, env) {
  if (!imageAbsPaths.length) return {};
  const out = execFileSync('swift', [OCR_SWIFT, ...imageAbsPaths], {
    env,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  return JSON.parse(out.trim() || '{}');
}

function formatSec(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = (s - mins * 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

function buildRulesDraftMarkdown(session) {
  const allItems = [...(session.stitched || []), ...(session.frames || [])];
  const lines = [
    `# 竞品页面自动采集记录：${session.title}`,
    '',
    `- **来源文件**：\`${session.sourceFile}\``,
    `- **采集时间**：${session.capturedAt.slice(0, 10)}`,
    `- **归属竞品**：\`${session.competitor}\``,
    `- **页面总数**：${allItems.length} 页（含拼接长图 ${(session.stitched || []).length} 张）`,
    '',
  ];

  for (const it of allItems) {
    lines.push(`## [${it.pageTypeLabel || '未分类'}] ${it.displayTitle} (${it.id})`);
    lines.push(`- 路径：\`${it.imagePath}\``);
    if (it.highlights?.length) {
      lines.push(`- 结构摘要：${it.highlights.join(' ｜ ')}`);
    }
    if (it.ocrText) {
      lines.push('', '```text', it.ocrText, '```', '');
    }
  }
  return lines.join('\n');
}

function processSingleVideo(videoPath, force, env) {
  const stat = fs.statSync(videoPath);
  const fileHash = sha256Short(videoPath);
  const slugBase = slugifyName(videoPath).slice(0, 28);
  const sessionId = `${slugBase}-${fileHash.slice(0, 6)}`;
  const sessionDir = path.join(SESSIONS_DIR, sessionId);
  const sessionJsonPath = path.join(sessionDir, 'session.json');

  let prevMeta = null;
  if (fs.existsSync(sessionJsonPath)) {
    prevMeta = JSON.parse(fs.readFileSync(sessionJsonPath, 'utf8'));
    if (prevMeta.manualStitched) {
      return { status: 'skipped', sessionId, session: prevMeta };
    }
    if (!force && prevMeta.sourceHash === fileHash && prevMeta.schemaV2) {
      return { status: 'skipped', sessionId, session: prevMeta };
    }
  }

  fs.mkdirSync(sessionDir, { recursive: true });
  execFileSync(
    'python3',
    [EXTRACT_PY, '--input', videoPath, '--out-dir', sessionDir, '--fps', '3.0'],
    { env, stdio: 'pipe', maxBuffer: 16 * 1024 * 1024 }
  );

  const extractRes = JSON.parse(
    fs.readFileSync(path.join(sessionDir, 'extract-result.json'), 'utf8')
  );

  const frameAbsList = extractRes.frames.map((f) => path.join(sessionDir, 'frames', f.fileName));
  const stitchedAbsList = extractRes.stitched.map((s) =>
    path.join(sessionDir, 'stitched', s.fileName)
  );
  const ocrMap = runBatchOcr([...stitchedAbsList, ...frameAbsList], env);

  const combinedOcr = Object.values(ocrMap)
    .map((x) => x.fullText || '')
    .join('\n');
  const autoCompetitor =
    prevMeta?.competitor && prevMeta.competitor !== 'unassigned'
      ? prevMeta.competitor
      : guessCompetitor(path.basename(videoPath), combinedOcr);

  // 被拼进长图的原始分屏帧打上标记，默认在画廊折叠或排后，优先展示完整长图，减少视觉重复
  const stitchedSourceSet = new Set();
  extractRes.stitched.forEach((s) => (s.sourceFrameIds || []).forEach((id) => stitchedSourceSet.add(id)));

  const stitched = extractRes.stitched.map((s) => {
    const abs = path.join(sessionDir, 'stitched', s.fileName);
    const ocr = ocrMap[abs] || { headerLines: [], bodyLines: [], footerLines: [], lines: [], fullText: '' };
    const cls = classifyScreenPage(ocr, 'stitched', { width: s.width, height: s.height });
    return {
      id: s.id,
      kind: 'stitched',
      fileName: s.fileName,
      imagePath: toRelPosix(abs),
      sourceFrameIds: s.sourceFrameIds,
      timestampLabel: `长图 ${formatSec(s.startTimestampSec)}~${formatSec(s.endTimestampSec)}`,
      width: s.width,
      height: s.height,
      competitor: autoCompetitor,
      pageType: cls.pageType,
      pageTypeLabel: cls.pageTypeLabel,
      subTag: cls.subTag,
      module: cls.module,
      displayTitle: cls.displayTitle,
      highlights: cls.highlights,
      slug: cls.slug,
      mergedIntoLong: false,
      selected: true,
      note: '',
      headerLines: ocr.headerLines || [],
      footerLines: ocr.footerLines || [],
      ocrLines: ocr.lines || [],
      ocrText: ocr.fullText || '',
    };
  });

  const frames = extractRes.frames.map((f) => {
    const abs = path.join(sessionDir, 'frames', f.fileName);
    const ocr = ocrMap[abs] || { headerLines: [], bodyLines: [], footerLines: [], lines: [], fullText: '' };
    const cls = classifyScreenPage(ocr, 'frame', { width: f.width, height: f.height });
    const isMerged = stitchedSourceSet.has(f.id);
    return {
      id: f.id,
      kind: 'frame',
      fileName: f.fileName,
      imagePath: toRelPosix(abs),
      timestampSec: f.timestampSec,
      timestampLabel: formatSec(f.timestampSec),
      width: f.width,
      height: f.height,
      competitor: autoCompetitor,
      pageType: cls.pageType,
      pageTypeLabel: cls.pageTypeLabel,
      subTag: cls.subTag,
      module: cls.module,
      displayTitle: cls.displayTitle,
      highlights: cls.highlights,
      slug: cls.slug,
      mergedIntoLong: isMerged,
      selected: !isMerged,
      note: '',
      headerLines: ocr.headerLines || [],
      footerLines: ocr.footerLines || [],
      ocrLines: ocr.lines || [],
      ocrText: ocr.fullText || '',
    };
  });

  const primaryModule = stitched[0]?.module || frames[0]?.module || 'voice-room';

  const sessionData = {
    schemaV2: true,
    id: sessionId,
    title: path.basename(videoPath, path.extname(videoPath)),
    sourceFile: toRelPosix(videoPath),
    sourceHash: fileHash,
    capturedAt: stat.mtime.toISOString(),
    processedAt: new Date().toISOString(),
    durationSec: extractRes.durationSec,
    competitor: autoCompetitor,
    module: primaryModule,
    stitched,
    frames,
    exportedFiles: prevMeta?.exportedFiles || [],
  };

  const draftMdPath = path.join(sessionDir, 'rules-draft.md');
  fs.writeFileSync(draftMdPath, buildRulesDraftMarkdown(sessionData), 'utf8');
  sessionData.rulesDraftPath = toRelPosix(draftMdPath);

  fs.writeFileSync(sessionJsonPath, `${JSON.stringify(sessionData, null, 2)}\n`, 'utf8');
  return { status: 'processed', sessionId, session: sessionData };
}

function processSinglePdf(pdfPath, force, env) {
  const stat = fs.statSync(pdfPath);
  const fileHash = sha256Short(pdfPath);
  const slugBase = slugifyName(pdfPath).slice(0, 28);
  const sessionId = `pdf-${slugBase}-${fileHash.slice(0, 6)}`;
  const sessionDir = path.join(SESSIONS_DIR, sessionId);
  const sessionJsonPath = path.join(sessionDir, 'session.json');

  let prevMeta = null;
  if (fs.existsSync(sessionJsonPath)) {
    prevMeta = JSON.parse(fs.readFileSync(sessionJsonPath, 'utf8'));
    if (!force && prevMeta.sourceHash === fileHash && prevMeta.schemaV2) {
      return { status: 'skipped', sessionId, session: prevMeta };
    }
  }

  const stitchedDir = path.join(sessionDir, 'stitched');
  fs.mkdirSync(stitchedDir, { recursive: true });
  const destName = 'stitched-pdf-01.png';
  const destAbs = path.join(stitchedDir, destName);

  const pdfOut = execFileSync('swift', [PDF_TO_PNG_SWIFT, pdfPath, destAbs], {
    env,
    encoding: 'utf8',
  });
  const pdfMeta = JSON.parse(pdfOut.trim() || '{}');
  const dims = { width: pdfMeta.width || 1800, height: pdfMeta.height || 2400 };

  const ocrMap = runBatchOcr([destAbs], env);
  const ocr = ocrMap[destAbs] || { headerLines: [], bodyLines: [], footerLines: [], lines: [], fullText: '' };
  const cls = classifyScreenPage(ocr, 'stitched', dims);
  const rawTitle = path.basename(pdfPath, path.extname(pdfPath));
  const autoCompetitor =
    prevMeta?.competitor && prevMeta.competitor !== 'unassigned'
      ? prevMeta.competitor
      : guessCompetitor(rawTitle, ocr.fullText || '');

  const displayTitle = rawTitle ? `${cls.pageTypeLabel} · ${rawTitle.slice(0, 22)}` : cls.displayTitle;

  const sessionData = {
    schemaV2: true,
    id: sessionId,
    title: displayTitle,
    sourceFile: toRelPosix(pdfPath),
    sourceHash: fileHash,
    capturedAt: stat.mtime.toISOString(),
    processedAt: new Date().toISOString(),
    durationSec: 0,
    competitor: autoCompetitor,
    module: cls.module,
    stitched: [
      {
        id: 'stitched-01',
        kind: 'stitched',
        fileName: destName,
        imagePath: toRelPosix(destAbs),
        timestampLabel: `PDF共${pdfMeta.pageCount || 1}页`,
        width: dims.width,
        height: dims.height,
        competitor: autoCompetitor,
        pageType: cls.pageType,
        pageTypeLabel: cls.pageTypeLabel,
        subTag: cls.subTag,
        module: cls.module,
        displayTitle,
        highlights: [`来源类型：PDF 导出长图（共 ${pdfMeta.pageCount || 1} 页）`, ...(cls.highlights || [])],
        slug: cls.slug,
        mergedIntoLong: false,
        selected: true,
        note: '',
        headerLines: ocr.headerLines || [],
        footerLines: ocr.footerLines || [],
        ocrLines: ocr.lines || [],
        ocrText: ocr.fullText || '',
      },
    ],
    frames: [],
    exportedFiles: prevMeta?.exportedFiles || [],
  };

  const draftMdPath = path.join(sessionDir, 'rules-draft.md');
  fs.writeFileSync(draftMdPath, buildRulesDraftMarkdown(sessionData), 'utf8');
  sessionData.rulesDraftPath = toRelPosix(draftMdPath);

  fs.writeFileSync(sessionJsonPath, `${JSON.stringify(sessionData, null, 2)}\n`, 'utf8');
  return { status: 'processed', sessionId, session: sessionData };
}

/**
 * 将新粘贴的下一屏截图无缝续拼到已有页面卡片下方，并增量合并 OCR 文本
 */
export function appendSliceToPage({ sessionId, itemId, imageBuffer, ext = '.png' }) {
  const env = buildExecEnv();
  const sessionDir = path.join(SESSIONS_DIR, sessionId);
  const sessionJsonPath = path.join(sessionDir, 'session.json');
  if (!fs.existsSync(sessionJsonPath)) {
    throw new Error('找不到要续拼的目标卡片');
  }

  const session = JSON.parse(fs.readFileSync(sessionJsonPath, 'utf8'));
  const allItems = [...(session.stitched || []), ...(session.frames || [])];
  const target = allItems.find((x) => x.id === itemId);
  if (!target) {
    throw new Error('找不到目标页面条目');
  }

  const currentAbs = path.join(CAPTURE_ROOT, target.imagePath);
  if (!fs.existsSync(currentAbs)) {
    throw new Error('目标卡片底图文件不存在');
  }

  const slicesDir = path.join(sessionDir, 'slices');
  const stitchedDir = path.join(sessionDir, 'stitched');
  fs.mkdirSync(slicesDir, { recursive: true });
  fs.mkdirSync(stitchedDir, { recursive: true });

  const rev = (Number(target.stitchCount) || 1) + 1;
  const slicePath = path.join(slicesDir, `slice-${String(rev).padStart(2, '0')}${ext}`);
  fs.writeFileSync(slicePath, imageBuffer);

  // 先单独对新粘贴的这一屏跑全分辨率 OCR，保证超长图第 N 屏小字依然 100% 清晰识别
  const ocrMap = runBatchOcr([slicePath], env);
  const sliceOcr = ocrMap[slicePath] || { lines: [], fullText: '' };

  const outName = `stitched-${target.id}-r${rev}.png`;
  const outAbs = path.join(stitchedDir, outName);

  const pyOut = execFileSync(
    'python3',
    [STITCH_APPEND_PY, '--base', currentAbs, '--append', slicePath, '--output', outAbs],
    { env, encoding: 'utf8' }
  );
  const stitchRes = JSON.parse(pyOut.trim() || '{}');

  // 删除旧修订版拼接图（保留原始第 1 帧备份不动）
  if (target.imagePath.includes('/stitched/stitched-') && currentAbs !== outAbs && fs.existsSync(currentAbs)) {
    try {
      fs.unlinkSync(currentAbs);
    } catch {
      // ignore
    }
  }

  // 合并去重相邻重复 OCR 行（跳过重复的浏览器/飞书顶栏行）
  const existingLines = target.ocrLines || [];
  const tailSet = new Set(existingLines.slice(-12).concat(existingLines.slice(0, 4)));
  const appendedLines = (sliceOcr.lines || []).filter((l) => !tailSet.has(l));
  const mergedLines = [...existingLines, ...appendedLines];

  target.kind = 'stitched';
  target.stitchCount = rev;
  target.fileName = outName;
  target.imagePath = toRelPosix(outAbs);
  target.width = stitchRes.width || target.width;
  target.height = stitchRes.height || target.height;
  target.ocrLines = mergedLines;
  target.ocrText = mergedLines.join('\n');

  if (!target.competitor || target.competitor === 'unassigned') {
    const detectedComp = guessCompetitor(session.sourceFile || '', target.ocrText);
    if (detectedComp !== 'unassigned') {
      session.competitor = detectedComp;
      target.competitor = detectedComp;
    }
  }

  session.manualStitched = true;
  session.processedAt = new Date().toISOString();

  const draftMdPath = path.join(sessionDir, 'rules-draft.md');
  fs.writeFileSync(draftMdPath, buildRulesDraftMarkdown(session), 'utf8');
  fs.writeFileSync(sessionJsonPath, `${JSON.stringify(session, null, 2)}\n`, 'utf8');

  const bundle = syncSessionsBundle();
  return {
    stitchMode: stitchRes.mode || 'stack',
    stitchCount: rev,
    width: target.width,
    height: target.height,
    uid: `${sessionId}__${target.id}`,
    bundle,
  };
}

function processSingleImage(imagePath, force, env) {
  const stat = fs.statSync(imagePath);
  const fileHash = sha256Short(imagePath);
  const slugBase = slugifyName(imagePath).slice(0, 28);
  const sessionId = `img-${slugBase}-${fileHash.slice(0, 6)}`;
  const sessionDir = path.join(SESSIONS_DIR, sessionId);
  const sessionJsonPath = path.join(sessionDir, 'session.json');

  let prevMeta = null;
  if (fs.existsSync(sessionJsonPath)) {
    prevMeta = JSON.parse(fs.readFileSync(sessionJsonPath, 'utf8'));
    if (prevMeta.manualStitched) {
      return { status: 'skipped', sessionId, session: prevMeta };
    }
    if (!force && prevMeta.sourceHash === fileHash && prevMeta.schemaV2) {
      return { status: 'skipped', sessionId, session: prevMeta };
    }
  }

  const framesDir = path.join(sessionDir, 'frames');
  fs.mkdirSync(framesDir, { recursive: true });
  const ext = path.extname(imagePath).toLowerCase() || '.png';
  const destName = `frame-01${ext}`;
  const destAbs = path.join(framesDir, destName);
  fs.copyFileSync(imagePath, destAbs);

  const dims = detectImageSize(destAbs);
  const ocrMap = runBatchOcr([destAbs], env);
  const ocr = ocrMap[destAbs] || { headerLines: [], bodyLines: [], footerLines: [], lines: [], fullText: '' };
  const cls = classifyScreenPage(ocr, 'frame', dims);
  const autoCompetitor =
    prevMeta?.competitor && prevMeta.competitor !== 'unassigned'
      ? prevMeta.competitor
      : guessCompetitor(path.basename(imagePath), ocr.fullText || '');

  const sessionData = {
    schemaV2: true,
    id: sessionId,
    title: cls.displayTitle,
    sourceFile: toRelPosix(imagePath),
    sourceHash: fileHash,
    capturedAt: stat.mtime.toISOString(),
    processedAt: new Date().toISOString(),
    durationSec: 0,
    competitor: autoCompetitor,
    module: cls.module,
    stitched: [],
    frames: [
      {
        id: 'frame-01',
        kind: 'frame',
        fileName: destName,
        imagePath: toRelPosix(destAbs),
        timestampSec: 0,
        timestampLabel: '截图',
        width: dims.width,
        height: dims.height,
        competitor: autoCompetitor,
        pageType: cls.pageType,
        pageTypeLabel: cls.pageTypeLabel,
        subTag: cls.subTag,
        module: cls.module,
        displayTitle: cls.displayTitle,
        highlights: cls.highlights,
        slug: cls.slug,
        mergedIntoLong: false,
        selected: true,
        note: '',
        headerLines: ocr.headerLines || [],
        footerLines: ocr.footerLines || [],
        ocrLines: ocr.lines || [],
        ocrText: ocr.fullText || '',
      },
    ],
    exportedFiles: prevMeta?.exportedFiles || [],
  };

  const draftMdPath = path.join(sessionDir, 'rules-draft.md');
  fs.writeFileSync(draftMdPath, buildRulesDraftMarkdown(sessionData), 'utf8');
  sessionData.rulesDraftPath = toRelPosix(draftMdPath);

  fs.writeFileSync(sessionJsonPath, `${JSON.stringify(sessionData, null, 2)}\n`, 'utf8');
  return { status: 'processed', sessionId, session: sessionData };
}

export function syncSessionsBundle() {
  fs.mkdirSync(SESSIONS_DIR, { recursive: true });
  const entries = fs.readdirSync(SESSIONS_DIR, { withFileTypes: true });
  const sessions = [];

  for (const ent of entries) {
    if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
    const p = path.join(SESSIONS_DIR, ent.name, 'session.json');
    if (fs.existsSync(p)) {
      try {
        sessions.push(JSON.parse(fs.readFileSync(p, 'utf8')));
      } catch {
        // ignore broken dir
      }
    }
  }

  sessions.sort((a, b) => String(b.processedAt || '').localeCompare(String(a.processedAt || '')));

  const tagConfig = loadTagConfig();
  const subTagsByPageType = tagConfig.subTagsByPageType || {};

  // 自动展平为「一页一卡片」的直观页面墙列表（优先展示长图与未被长图吸收的独立帧）
  const pages = [];
  for (const s of sessions) {
    const items = [...(s.stitched || []), ...(s.frames || [])];
    for (const it of items) {
      const pageTypeObj = it.pageType ? PAGE_TYPE_LIST.find((p) => p.id === it.pageType) || null : null;
      const subTag = (it.subTag || '').trim();
      if (subTag && pageTypeObj) {
        if (!subTagsByPageType[pageTypeObj.id]) subTagsByPageType[pageTypeObj.id] = [];
        if (!subTagsByPageType[pageTypeObj.id].includes(subTag)) {
          subTagsByPageType[pageTypeObj.id].push(subTag);
        }
      }
      pages.push({
        uid: `${s.id}__${it.id}`,
        sessionId: s.id,
        sessionTitle: s.title,
        capturedAt: s.capturedAt,
        processedAt: s.processedAt,
        id: it.id,
        kind: it.kind,
        stitchCount: it.stitchCount || 1,
        imagePath: it.imagePath,
        width: it.width || 440,
        height: it.height || 956,
        timestampLabel: it.timestampLabel,
        competitor: it.competitor || s.competitor || 'unassigned',
        pageType: pageTypeObj ? pageTypeObj.id : '',
        pageTypeLabel: pageTypeObj ? pageTypeObj.label : '',
        subTag,
        pageColor: pageTypeObj ? pageTypeObj.color : 'unset',
        module: it.module || pageTypeObj?.module || s.module || '',
        displayTitle: it.displayTitle || s.title,
        highlights: it.highlights || [],
        ocrText: it.ocrText || '',
        ocrLines: it.ocrLines || [],
        mergedIntoLong: Boolean(it.mergedIntoLong),
        note: it.note || '',
      });
    }
  }

  const bundle = {
    schemaVersion: '2.1',
    updatedAt: new Date().toISOString(),
    competitors: COMPETITOR_LIST.map(({ id, label }) => ({ id, label })),
    modules: MODULE_LIST,
    pageTypes: PAGE_TYPE_LIST,
    subTagsByPageType,
    pages,
    sessions,
  };

  const jsonPath = path.join(SESSIONS_DIR, 'sessions-data.json');
  const jsPath = path.join(SESSIONS_DIR, 'sessions-data.js');
  fs.writeFileSync(jsonPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  fs.writeFileSync(
    jsPath,
    `// Auto-generated by scripts/process-capture.mjs\nwindow.CAPTURE_SESSIONS = ${JSON.stringify(bundle, null, 2)};\n`,
    'utf8'
  );
  return bundle;
}

export function runPipeline({ force = false, syncOnly = false } = {}) {
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
  fs.mkdirSync(SESSIONS_DIR, { recursive: true });

  if (syncOnly) {
    const bundle = syncSessionsBundle();
    return { processedCount: 0, skippedCount: 0, totalPages: bundle.pages.length, bundle };
  }

  const env = buildExecEnv();
  const files = fs
    .readdirSync(RECORDINGS_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => path.join(RECORDINGS_DIR, e.name));

  let processedCount = 0;
  let skippedCount = 0;
  const processedIds = [];

  for (const abs of files) {
    const ext = path.extname(abs).toLowerCase();
    let res = null;
    if (VIDEO_EXTS.has(ext)) {
      res = processSingleVideo(abs, force, env);
    } else if (IMAGE_EXTS.has(ext)) {
      res = processSingleImage(abs, force, env);
    } else if (PDF_EXTS.has(ext)) {
      res = processSinglePdf(abs, force, env);
    }
    if (res) {
      if (res.status === 'processed') {
        processedCount += 1;
        processedIds.push(res.sessionId);
      } else {
        skippedCount += 1;
      }
    }
  }

  const bundle = syncSessionsBundle();
  return {
    processedCount,
    skippedCount,
    processedIds,
    totalPages: bundle.pages.length,
    bundle,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const force = process.argv.includes('--force');
  const syncOnly = process.argv.includes('--sync');
  const summary = runPipeline({ force, syncOnly });
  console.log(
    JSON.stringify(
      {
        ok: true,
        processedCount: summary.processedCount,
        skippedCount: summary.skippedCount,
        totalPages: summary.totalPages,
      },
      null,
      2
    )
  );
}
