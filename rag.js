/* rag.js — 制度条款检索内核（Policy RAG）
 * 契约 = 《Sentinel-EX 规格说明书》v0.1 §4，与 policy.js / policy_expense.js 条款包配套。
 * 设计原则：零依赖、确定性（无随机、同输入同输出）、可审计（检索得分随轨迹导出）。
 * 浏览器：window.PolicyRAG；Node：require("./rag.js")。
 * 用法：
 *   PolicyRAG.index(PACK)                 // 装载条款包（数组）
 *   PolicyRAG.retrieve("夜间集中下单", {types:["r1"], k:3})
 *   PolicyRAG.citeForAccount(["r1","r3"]) // 复核面板用：按命中规则给引用
 *   PolicyRAG.byIds(["PAF-01"])           // 证据导出用
 */
(function () {
  "use strict";

  /* ---------- 分词：CJK 双字组 + 拉丁/数字串 ---------- */
  function tokenize(text) {
    if (!text) return [];
    var s = String(text).toLowerCase();
    var out = [];
    var latin = s.match(/[a-z0-9_.\-]+/g) || [];
    for (var i = 0; i < latin.length; i++) out.push(latin[i]);
    var cjk = s.match(/[\u4e00-\u9fff]+/g) || [];
    for (var j = 0; j < cjk.length; j++) {
      var seg = cjk[j];
      if (seg.length === 1) { out.push(seg); continue; }
      for (var k = 0; k < seg.length - 1; k++) out.push(seg.substr(k, 2));
    }
    return out;
  }

  /* ---------- 索引状态 ---------- */
  var DOCS = [];        // [{clause, terms:{term:tf}, len}]
  var DF = {};          // term -> doc freq
  var N = 0;
  var AVG_LEN = 1;
  var K1 = 1.2, B = 0.75;

  function index(pack) {
    if (!pack || !pack.length) return 0;
    DOCS = []; DF = {}; N = 0; AVG_LEN = 1;
    for (var i = 0; i < pack.length; i++) {
      var c = pack[i];
      var bag = {};
      var terms = tokenize([c.id, c.title, c.text, (c.applies_to || []).join(" "), (c.keywords || []).join(" ")].join(" "));
      for (var t = 0; t < terms.length; t++) bag[terms[t]] = (bag[terms[t]] || 0) + 1;
      for (var w in bag) DF[w] = (DF[w] || 0) + 1;
      DOCS.push({ clause: c, bag: bag, len: terms.length });
    }
    N = DOCS.length;
    var total = 0;
    for (var d = 0; d < N; d++) total += DOCS[d].len;
    AVG_LEN = total / N;
    return N;
  }

  /* ---------- BM25-lite 检索（types 过滤在前，得分在后） ---------- */
  function scoreDoc(queryTerms, doc) {
    var s = 0;
    for (var i = 0; i < queryTerms.length; i++) {
      var term = queryTerms[i];
      var tf = doc.bag[term];
      if (!tf) continue;
      var df = DF[term] || 0;
      var idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);
      s += idf * (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * doc.len / AVG_LEN));
    }
    return s;
  }

  function retrieve(query, opts) {
    opts = opts || {};
    var k = opts.k || 3;
    var types = opts.types || null;   // 如 ["r1","r3"]；null = 全库
    var minScore = opts.min_score || 0;
    var qTerms = tokenize(query);
    var hits = [];
    for (var d = 0; d < N; d++) {
      var c = DOCS[d].clause;
      if (types) {
        var ap = c.applies_to || [];
        var ok = false;
        for (var x = 0; x < types.length; x++) { if (ap.indexOf(types[x]) >= 0) { ok = true; break; } }
        if (!ok) continue;
      }
      var sc = scoreDoc(qTerms, DOCS[d]);
      if (sc > minScore) hits.push({ clause: c, score: sc });
    }
    hits.sort(function (a, b) { return b.score - a.score; }); // 稳定：得分并列按条款 id 兜底
    for (var m = 0; m < hits.length - 1; m++) {
      if (hits[m].score === hits[m + 1].score && hits[m].clause.id > hits[m + 1].clause.id) {
        var tmp = hits[m]; hits[m] = hits[m + 1]; hits[m + 1] = tmp;
      }
    }
    return hits.slice(0, k);
  }

  /* ---------- 面板与导出的便捷封装 ---------- */
  function citeForAccount(ruleHits, k) {
    // ruleHits: ["r1","r3"]（命中规则 id 数组）
    if (!ruleHits || !ruleHits.length) return [];
    return retrieve(ruleHits.join(" "), { types: ruleHits, k: k || 2 })
      .concat(retrieve(ruleHits.join(" "), { types: null, k: k || 2 }))
      .filter(function (h, i, arr) {
        return arr.findIndex(function (x) { return x.clause.id === h.clause.id; }) === i;
      })
      .slice(0, k || 2);
  }

  function byIds(ids) {
    var want = {}; for (var i = 0; i < ids.length; i++) want[ids[i]] = true;
    return DOCS.filter(function (d) { return want[d.clause.id]; }).map(function (d) { return d.clause; });
  }

  function citeIds(hits) { return hits.map(function (h) { return h.clause.id; }); }
  function citeText(hits) {
    return hits.map(function (h) { return h.clause.id + " " + h.clause.title; }).join("；");
  }
  function size() { return N; }

  var API = {
    tokenize: tokenize, index: index, retrieve: retrieve,
    citeForAccount: citeForAccount, byIds: byIds,
    citeIds: citeIds, citeText: citeText, size: size
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
  if (typeof window !== "undefined") { window.PolicyRAG = API; }
})();
