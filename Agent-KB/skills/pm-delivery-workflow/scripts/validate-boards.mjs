#!/usr/local/bin/node
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";

const args = process.argv.slice(2);
const flagPrdOnly = args.includes("--prd-only");
const checkScreenshots = args.includes("--screenshots");
const manualBrowser = args.includes("--browser");
const dirArg = args.find((a) => !a.startsWith("-")) || ".";
const targetDir = path.resolve(dirArg);
const contractFile = fs.existsSync(path.join(targetDir, "README.md"))
  ? path.join(targetDir, "README.md")
  : path.join(targetDir, "FEATURE_CONTRACT.md");
const htmlFile = path.join(targetDir, "index.html");
const prdFile = path.join(targetDir, "PRD.md");

if (!fs.existsSync(contractFile)) {
  console.error(JSON.stringify({ ok: false, error: "Contract file (README.md / FEATURE_CONTRACT.md) not found", targetDir }));
  process.exit(1);
}

const md = fs.readFileSync(contractFile, "utf8");

// 截取「背景与基调」与「白名单」章节，识别是否为「仅PRD」模式，并避免把后台字段表（如 F01）误判为缺失画板
const lines = md.split(/\r?\n/);
let currentHeading = "";
const bgLines = [];
const sectionLines = [];
for (const line of lines) {
  if (/^##\s+/.test(line)) currentHeading = line;
  if (currentHeading.includes("背景") || /^##\s+1\b/.test(currentHeading)) bgLines.push(line);
  if (currentHeading.includes("白名单")) sectionLines.push(line);
}
const bgText = bgLines.join("\n");
const isPrdOnly =
  flagPrdOnly ||
  /(?:交付范围|范围|模式)[^\n]*(?:仅\s*PRD|只(?:输出|写)\s*PRD)/i.test(bgText) ||
  (/(?:^|[：:\s`（(])仅\s*PRD(?:[`）)\s，,。]|$)/im.test(bgText) && !/原型\s*\+\s*PRD/i.test(bgText));
const scanText = sectionLines.length > 0 ? sectionLines.join("\n") : md;

// 支持 S01、ADM01、VIP02 以及插队子状态 S02a、S02-1 等格式
const codePattern = "[A-Z]{1,4}\\d{1,3}(?:-[A-Za-z0-9]+|[a-z])?";
const codeRegex = new RegExp(`^${codePattern}$`);
const clean = (value) => value.trim().replace(/^(\*\*|`)(.*?)\1$/, "$2").trim();
const rows = scanText.split(/\r?\n/).filter(line => /^\s*\|/.test(line))
  .map(line => line.split(/(?<!\\)\|/).slice(1, 3).map(cell => clean(cell.replace(/\\\|/g, "|"))))
  .filter(([code]) => codeRegex.test(code));
const mdCodes = rows.map(([code]) => code);
const uniqueMd = [...new Set(mdCodes)];
const duplicates = values => [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];
const duplicateInMd = duplicates(mdCodes);

if (isPrdOnly) {
  if (!fs.existsSync(prdFile)) {
    console.error(JSON.stringify({ ok: false, mode: "prd-only", error: "PRD.md not found", targetDir }));
    process.exit(1);
  }
  const prd = fs.readFileSync(prdFile, "utf8");
  const prdCoveredCodes = uniqueMd.filter((code) => {
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:\\[${escaped}\\]|(?<![A-Za-z0-9-])${escaped}(?![A-Za-z0-9-]))`).test(prd);
  });
  const missingInPrd = uniqueMd.filter((c) => !prdCoveredCodes.includes(c));
  const result = {
    ok: uniqueMd.length > 0 && !duplicateInMd.length && !missingInPrd.length && !checkScreenshots,
    ...(checkScreenshots && {error: "截图校验需要原型，不能与仅 PRD 模式同时使用"}),
    duplicateInMd,
    mode: "prd-only",
    contract: path.basename(contractFile),
    mdCodes: uniqueMd,
    prdCoveredCodes,
    missingInPrd,
  };
  console.log(JSON.stringify(result));
  if (!result.ok) process.exit(1);
  process.exit(0);
}

if (!fs.existsSync(htmlFile)) {
  console.error(JSON.stringify({ ok: false, error: "index.html not found", targetDir }));
  process.exit(1);
}

// 在真实页面加载后读取 DOM，避免注释、脚本字符串及引号格式造成误判。
async function inspectPage(files) {
  const frame = document.querySelector("iframe");
  const page = frame.contentDocument;
  await page.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const boards = [...page.querySelectorAll("section.board-section")].map(el => {
    const { width, height } = el.getBoundingClientRect();
    const visible = width > 0 && height > 0 &&
      el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true});
    return {code: el.dataset.boardCode || "", name: el.dataset.boardName || "", visible, width, height};
  });
  const images = [];
  for (const file of files) {
    const img = new Image();
    img.src = "assets/" + encodeURIComponent(file);
    try { await img.decode(); } catch { /* 返回零尺寸，由校验器标记坏图 */ }
    images.push({file, width: img.naturalWidth, height: img.naturalHeight});
  }
  return {boards, images};
}

// 仅在回环地址临时提供当前原型和静态资源，不公开 README、PRD 或目录列表。
async function render(files) {
  const prefix = "/" + randomUUID() + "/";
  const root = fs.realpathSync(targetDir) + path.sep;
  const types = {".html":"text/html", ".css":"text/css", ".js":"text/javascript", ".mjs":"text/javascript",
    ".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".gif":"image/gif", ".svg":"image/svg+xml",
    ".webp":"image/webp", ".avif":"image/avif", ".woff":"font/woff", ".woff2":"font/woff2", ".ttf":"font/ttf",
    ".otf":"font/otf", ".mp4":"video/mp4", ".webm":"video/webm"};
  const report = Promise.withResolvers();
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    try {
      const url = req.url.split("?")[0];
      if (!url.startsWith(prefix)) return res.writeHead(404).end();
      const file = decodeURIComponent(url.slice(prefix.length));
      if (file === "result" && req.method === "POST") {
        let data = "";
        req.setEncoding("utf8");
        for await (const part of req) {
          data += part;
          if (data.length > 2e6) return res.writeHead(413).end();
        }
        const result = JSON.parse(data);
        res.end("OK");
        report.resolve(result);
        return;
      }
      if (req.method !== "GET") return res.writeHead(405).end();
      if (!file) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end('<!doctype html><style>iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style>' +
          '<iframe src="index.html"></iframe><script>window.onload = async () => {' +
          'let out; try {out=await (' + inspectPage.toString() + ')(' + JSON.stringify(files) +
          ')} catch(e){out={error:String(e)}};' +
          'await fetch("result",{method:"POST",body:JSON.stringify(out)});' +
          'document.body.innerText=JSON.stringify(out,null,2);};</script>');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      if (!types[ext] || (ext === ".html" && file !== "index.html") ||
          file.split("/").some(p => p.startsWith("."))) return res.writeHead(404).end();
      const source = fs.realpathSync(path.join(root, file));
      if (!source.startsWith(root) || !fs.statSync(source).isFile()) return res.writeHead(404).end();
      res.setHeader("Content-Type", types[ext]);
      fs.createReadStream(source).on("error", () => res.destroy()).pipe(res);
    } catch { res.writeHead(404).end(); }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + prefix;
  const timer = setTimeout(() => report.reject(new Error("等待浏览器渲染超时")), manualBrowser ? 120000 : 30000);
  let chrome, profile;
  try {
    if (manualBrowser) {
      console.error("用浏览器打开此临时校验地址：" + url);
    } else {
      const bin = process.env.CHROME_PATH || (process.platform === "darwin" ?
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "chromium");
      profile = fs.mkdtempSync(path.join(os.tmpdir(), "kb-boards-"));
      chrome = spawn(bin, ["--headless", "--no-first-run", "--no-default-browser-check",
        "--disable-background-networking", "--user-data-dir=" + profile, url], {stdio:"ignore"});
      chrome.on("error", e => report.reject(e));
      chrome.on("exit", () => report.reject(new Error("Chrome 在渲染完成前退出")));
    }
    const result = await report.promise;
    if (result.error) throw new Error(result.error);
    return result;
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeIdleConnections();
    if (chrome?.pid && chrome.exitCode === null && !chrome.signalCode) {
      const closed = once(chrome, "close");
      chrome.kill();
      await closed;
    }
    if (profile) fs.rmSync(profile, {recursive:true, force:true, maxRetries:3});
  }
}

const assets = path.join(targetDir, "assets");
const files = checkScreenshots && fs.existsSync(assets) ? fs.readdirSync(assets)
  .filter(file => /\.png$/i.test(file) && codeRegex.test(file.slice(0, -4))) : [];
let rendered;
try {
  rendered = await render(files);
} catch (e) {
  console.error(JSON.stringify({ok:false, error:e.message, duplicateInMd,
    hint:"可设置 CHROME_PATH，或加 --browser 后由 Agent 打开临时校验地址。"}));
  process.exit(1);
}
const {boards, images} = rendered;
const domCodes = boards.map(b => b.code);
const uniqueDom = [...new Set(domCodes)];
const names = new Map(rows);
const issues = {
  duplicateInMd,
  missingInDom: uniqueMd.filter(code => !uniqueDom.includes(code)),
  extraInDom: uniqueDom.filter(code => !names.has(code)),
  duplicateInDom: duplicates(domCodes),
  nameMismatch: boards.filter(b => names.has(b.code) && (!b.name.trim() || names.get(b.code) !== b.name.trim()))
    .map(b => ({code:b.code, expected:names.get(b.code), actual:b.name})),
  hiddenBoards: boards.filter(b => !b.visible).map(b => b.code),
};
if (checkScreenshots) {
  issues.missingScreenshots = uniqueMd.filter(code => !files.includes(code + ".png"));
  issues.extraScreenshots = files.filter(file => !names.has(file.slice(0, -4)));
  issues.duplicateScreenshots = duplicates(files.map(file => file.slice(0, -4)));
  issues.invalidScreenshots = images.filter(img => {
    const board = boards.find(b => b.code === img.file.slice(0, -4));
    if (!img.width || !img.height) return true;
    // 高清图允许等比放大；按 CSS 像素留出边缘取整误差。
    return board?.visible && Math.abs(img.width * board.height - img.height * board.width) >
      2 * Math.max(img.width, img.height, board.width, board.height);
  }).map(img => img.file);
}
const ok = uniqueMd.length > 0 && Object.values(issues).every(list => !list.length);
console.log(JSON.stringify({ok, contract:path.basename(contractFile), mdCodes:uniqueMd,
  domCodes:uniqueDom, ...issues, screenshotsChecked:checkScreenshots}));
if (!ok) process.exitCode = 1;
