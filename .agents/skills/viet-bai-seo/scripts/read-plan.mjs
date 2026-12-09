#!/usr/bin/env node
/**
 * Đọc file SEO plan (CSV xuất từ Google Sheets) và trả về ĐÚNG MỘT dòng cần viết, đã làm sạch.
 *
 *   node .agents/skills/viet-bai-seo/scripts/read-plan.mjs "<file.csv>"             # bài kế tiếp
 *   node .agents/skills/viet-bai-seo/scripts/read-plan.mjs "<file.csv>" --row 7     # bài có STT = 7
 *   node .agents/skills/viet-bai-seo/scripts/read-plan.mjs "<file.csv>" --list      # danh sách bài chưa viết (gọn)
 *
 * - Tự điền lại các ô bị gộp (Content Pillar, Content Angle) khi xuất CSV.
 * - Chọn bài kế tiếp: Trạng thái = CHƯA VIẾT, ưu tiên (1 trước), rồi Volume cao, rồi STT nhỏ.
 * - Đổi "Gắn với bộ môn / dịch vụ" thành đường dẫn trang nội bộ và gợi ý chuyên mục CMS theo plan-map.json.
 * - Chỉ in JSON của 1 dòng, nên agent không phải đọc cả file (tiết kiệm token).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const MAP = JSON.parse(fs.readFileSync(path.join(here, '..', 'plan-map.json'), 'utf8'));

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--row');
const rowIdx = args.indexOf('--row');
const wantRow = rowIdx >= 0 ? String(args[rowIdx + 1]).trim() : null;
const list = args.includes('--list');
if (!file || !fs.existsSync(file)) {
  console.error('Cách dùng: read-plan.mjs "<file.csv>" [--row N | --list]');
  process.exit(1);
}

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

// CSV theo RFC 4180 (ô có dấu phẩy, xuống dòng, nháy kép)
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

const rows = parseCsv(fs.readFileSync(file, 'utf8'));
if (rows.length < 2) { console.error('File trống hoặc thiếu dòng dữ liệu.'); process.exit(1); }

// Tìm cột theo tên (không dấu, không phân biệt hoa thường), chấp nhận cả định dạng cũ
const header = rows[0].map(norm);
const find = (...names) => header.findIndex((h) => names.some((n) => h === n || h.startsWith(n)));
const col = {
  stt: find('stt'),
  pillar: find('content pillar', 'pillar'),
  angle: find('content angle', 'angle'),
  topic: find('chu de'),
  kw: find('tu khoa chinh'),
  kw2: find('tu khoa phu'),
  vol: find('volume'),
  intent: find('search intent'),
  prio: find('uu tien'),
  link: find('gan voi', 'ghi chu'),   // định dạng cũ: cột "Ghi chú" chứa "Hybrid + Fox Run"
  angleNote: find('goc nhin'),
  status: find('trang thai'),
  url: find('link'),
};
for (const k of ['topic', 'kw', 'status']) {
  if (col[k] < 0) { console.error(`Thiếu cột bắt buộc: ${k === 'topic' ? 'Chủ đề' : k === 'kw' ? 'Từ khóa chính' : 'Trạng thái'}. Kiểm tra dòng tiêu đề của file.`); process.exit(1); }
}

// Điền lại ô gộp (ô trống = giữ giá trị dòng trên)
let lastPillar = '', lastAngle = '';
const items = [];
for (let r = 1; r < rows.length; r++) {
  const get = (c) => (c >= 0 ? String(rows[r][c] ?? '').trim() : '');
  if (get(col.pillar)) lastPillar = get(col.pillar);
  if (get(col.angle)) lastAngle = get(col.angle);
  const topic = get(col.topic);
  if (!topic) continue; // dòng trống / dòng tiêu đề phụ
  const st = norm(get(col.status));
  const status = st.includes('chua viet') || st === '' ? 'CHUA_VIET' : st.includes('nhap') ? 'NHAP' : 'DA_DANG';
  const kwRaw = get(col.kw);
  const kwList = kwRaw.split(/[\/;]/).map((x) => x.trim()).filter(Boolean);
  items.push({
    stt: get(col.stt) || String(r),
    pillar: lastPillar,
    angle: lastAngle,
    topic,
    keyword: kwList[0] || '',
    keywordExtra: [...kwList.slice(1), ...get(col.kw2).split(/[;\/]/).map((x) => x.trim()).filter(Boolean)],
    volume: Number(String(get(col.vol)).replace(/[^\d]/g, '')) || 0,
    intent: get(col.intent),
    priority: Number(get(col.prio)) || 9,
    linkNames: get(col.link),
    note: get(col.angleNote),
    status,
    url: get(col.url),
  });
}

// "Fox Run; Độ Khớp", "Hybrid + Fox Run" -> đường dẫn trang nội bộ
function resolvePages(...names) {
  const pages = new Set();
  const unknown = [];
  for (const raw of names.join(';').split(/[;+,\/]/).map((x) => x.trim()).filter(Boolean)) {
    const key = norm(raw);
    const hit = Object.entries(MAP.pages).find(([k]) => key === k || key.includes(k));
    if (hit) pages.add(hit[1]); else unknown.push(raw);
  }
  return { pages: [...pages], unknown };
}

function enrich(it) {
  const pillarKey = norm(it.pillar);
  const pm = Object.entries(MAP.pillars).find(([k]) => pillarKey === k || pillarKey.includes(k));
  const { pages, unknown } = resolvePages(it.linkNames, it.pillar);
  return {
    stt: it.stt, topic: it.topic,
    mainKeyword: it.keyword, secondaryKeywords: it.keywordExtra,
    volume: it.volume, searchIntent: it.intent || '(chưa ghi, hãy suy từ chủ đề)',
    pillar: it.pillar, angle: it.angle, note: it.note || null,
    suggestedCategory: pm ? pm[1] : '(chưa có trong plan-map.json, hãy chọn TẬP LUYỆN / MASSAGE / PHỤC HỒI)',
    internalLinkTargets: pages,
    unknownLinkNames: unknown,
  };
}

const pending = items.filter((i) => i.status === 'CHUA_VIET')
  .sort((a, b) => a.priority - b.priority || b.volume - a.volume || Number(a.stt) - Number(b.stt));

if (list) {
  console.log(`Chưa viết: ${pending.length} / ${items.length} bài. Đã soạn nháp: ${items.filter((i) => i.status === 'NHAP').length}. Đã đăng: ${items.filter((i) => i.status === 'DA_DANG').length}.`);
  for (const i of pending.slice(0, 25)) console.log(`STT ${i.stt} | ưu tiên ${i.priority === 9 ? '-' : i.priority} | vol ${i.volume} | ${i.pillar} | ${i.keyword} | ${i.topic}`);
  process.exit(0);
}

let pick;
if (wantRow) {
  pick = items.find((i) => String(i.stt) === wantRow);
  if (!pick) { console.error(`Không thấy bài có STT = ${wantRow}.`); process.exit(1); }
  if (pick.status !== 'CHUA_VIET') console.error(`Lưu ý: bài STT ${wantRow} đang ở trạng thái ${pick.status === 'NHAP' ? 'ĐÃ SOẠN NHÁP' : 'ĐÃ ĐĂNG'}.`);
} else {
  pick = pending[0];
  if (!pick) { console.log('Không còn bài nào ở trạng thái CHƯA VIẾT.'); process.exit(0); }
}
console.log(JSON.stringify({ next: enrich(pick), pendingLeft: pending.length - (pending.includes(pick) ? 1 : 0), afterDone: `Nhắc người dùng đổi Trạng thái dòng STT ${pick.stt} thành "ĐÃ SOẠN NHÁP" trong Google Sheet.` }, null, 2));
