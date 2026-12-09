// FILE SINH TỰ ĐỘNG từ src/lib/markdownParser.ts bởi scripts/build-functions-shared.mjs. Đừng sửa tay.
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/lib/markdownParser.ts
var markdownParser_exports = {};
__export(markdownParser_exports, {
  isHTML: () => isHTML,
  parseMarkdownToHTML: () => parseMarkdownToHTML
});
module.exports = __toCommonJS(markdownParser_exports);
var isHTML = (str) => {
  return /<[a-z][\s\S]*>/i.test(str);
};
var parseMarkdownToHTML = (md) => {
  if (!md) return "";
  if (isHTML(md)) {
    return md;
  }
  const lines = md.split("\n");
  let inList = false;
  const htmlLines = lines.map((line) => {
    let processedLine = line.replace(/\[(.*?)\]\((.*?)\)/g, (_m, text, url) => {
      const cls = "text-brand-orange hover:underline font-semibold transition-colors";
      const isInternal = /^\//.test(url) || /^(https?:\/\/)?(www\.)?activefox\.vn/i.test(url);
      if (isInternal) {
        let href = url.replace(/^(https?:\/\/)?(www\.)?activefox\.vn/i, "");
        if (!href) href = "/";
        return `<a href="${href}" class="${cls}">${text}</a>`;
      }
      return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="${cls}">${text}</a>`;
    });
    processedLine = processedLine.replace(/\*\*(.*?)\*\*/g, '<strong class="font-bold text-[#2c1d11]">$1</strong>');
    const trimmed = processedLine.trim();
    if (!trimmed) {
      if (inList) {
        inList = false;
        return "</ul>";
      }
      return "";
    }
    if (trimmed.startsWith("## ")) {
      let prefix2 = "";
      if (inList) {
        prefix2 = "</ul>";
        inList = false;
      }
      return `${prefix2}<h2 class="text-2xl md:text-3xl font-monument text-[#2c1d11] mt-12 mb-6 uppercase tracking-tight">${trimmed.substring(3)}</h2>`;
    }
    if (trimmed.startsWith("### ")) {
      let prefix2 = "";
      if (inList) {
        prefix2 = "</ul>";
        inList = false;
      }
      return `${prefix2}<h3 class="text-xl md:text-2xl font-monument text-[#2c1d11] mt-8 mb-4 uppercase tracking-tight">${trimmed.substring(4)}</h3>`;
    }
    if (trimmed.startsWith("* ") || trimmed.startsWith("- ")) {
      let prefix2 = "";
      if (!inList) {
        prefix2 = '<ul class="list-disc pl-2 space-y-3 my-6 text-neutral-800 font-sans font-normal">';
        inList = true;
      }
      return `${prefix2}<li class="flex items-start gap-2.5"><span class="text-[#bd7a58] font-bold mt-1 text-xs">\u2022</span><span class="text-neutral-800 leading-8 font-sans text-base md:text-lg">${trimmed.substring(2)}</span></li>`;
    }
    if (trimmed.startsWith("> ")) {
      let prefix2 = "";
      if (inList) {
        prefix2 = "</ul>";
        inList = false;
      }
      return `${prefix2}<blockquote class="my-8 pl-6 border-l-4 border-brand-orange italic text-[#bd7a58] font-sans font-light text-base md:text-lg bg-neutral-50 py-4 pr-4 rounded-r-xl">${trimmed.substring(2)}</blockquote>`;
    }
    let prefix = "";
    if (inList) {
      prefix = "</ul>";
      inList = false;
    }
    return `${prefix}<p class="mb-6 font-sans font-normal text-neutral-800 leading-8 text-base md:text-lg">${trimmed}</p>`;
  });
  if (inList) {
    htmlLines.push("</ul>");
  }
  return htmlLines.filter((line) => line !== "").join("\n");
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  isHTML,
  parseMarkdownToHTML
});
