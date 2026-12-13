#!/usr/local/bin/node
import fs from "node:fs";
import path from "node:path";

const targetDir = path.resolve(process.argv[2] || ".");
const contractFile = fs.existsSync(path.join(targetDir, "README.md"))
  ? path.join(targetDir, "README.md")
  : path.join(targetDir, "FEATURE_CONTRACT.md");
const htmlFile = path.join(targetDir, "index.html");

if (!fs.existsSync(contractFile)) {
  console.error(JSON.stringify({ ok: false, error: "Contract file (README.md / FEATURE_CONTRACT.md) not found", targetDir }));
  process.exit(1);
}
if (!fs.existsSync(htmlFile)) {
  console.error(JSON.stringify({ ok: false, error: "index.html not found", targetDir }));
  process.exit(1);
}

const md = fs.readFileSync(contractFile, "utf8");
const html = fs.readFileSync(htmlFile, "utf8");

// 仅截取含「白名单」标题的二级章节，避免把后台字段表（如 F01）误判为缺失画板
const lines = md.split(/\r?\n/);
let inWhitelist = false;
const sectionLines = [];
for (const line of lines) {
  if (/^##\s+/.test(line)) {
    if (inWhitelist) break;
    if (line.includes("白名单")) inWhitelist = true;
  }
  if (inWhitelist) sectionLines.push(line);
}
const scanText = sectionLines.length > 0 ? sectionLines.join("\n") : md;

// 支持 S01、ADM01、VIP02 以及插队子状态 S02a、S02-1 等格式
const codePattern = "[A-Z]{1,4}\\d{1,3}(?:-[A-Za-z0-9]+|[a-z])?";
const mdRegex = new RegExp(`^\\|\\s*\\*?\\*?(${codePattern})\\*?\\*?\\s*\\|`, "gm");
const domRegex = new RegExp(`data-board-code="(${codePattern})"`, "g");

const mdCodes = [...scanText.matchAll(mdRegex)].map((m) => m[1]);
const domCodes = [...html.matchAll(domRegex)].map((m) => m[1]);

const uniqueMd = [...new Set(mdCodes)];
const uniqueDom = [...new Set(domCodes)];
const missingInDom = uniqueMd.filter((c) => !uniqueDom.includes(c));
const extraInDom = uniqueDom.filter((c) => !uniqueMd.includes(c));
const duplicateInDom = domCodes.filter((c, i) => domCodes.indexOf(c) !== i);

const result = {
  ok: uniqueMd.length > 0 && missingInDom.length === 0 && extraInDom.length === 0 && duplicateInDom.length === 0,
  contract: path.basename(contractFile),
  mdCodes: uniqueMd,
  domCodes: uniqueDom,
  missingInDom,
  extraInDom,
  duplicateInDom,
};

console.log(JSON.stringify(result));
if (!result.ok) process.exit(1);
