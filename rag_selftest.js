/* rag_selftest.js — RAG 内核与条款包自检（零依赖，node rag_selftest.js 直接运行）
 * 通过标准：全部断言通过则打印 ALL PASS 并退出码 0；任一失败退出码 1。
 */
"use strict";

var rag = require("./rag.js");
var fraudPack = require("./policy.js").packs.fraud;
var expensePack = require("./policy_expense.js").packs.expense;

var fails = 0;
function ok(cond, name) {
  if (cond) { console.log("PASS  " + name); }
  else { console.log("FAIL  " + name); fails++; }
}

/* ---- 1. 装载与规模 ---- */
var n1 = rag.index(fraudPack);
ok(n1 === fraudPack.length, "反舞弊条款包装载 " + n1 + "/" + fraudPack.length);
ok(rag.size() === fraudPack.length, "索引规模一致");

/* ---- 2. 语义检索：夜间集中下单 ---- */
var hits = rag.retrieve("账户 凌晨 集中 下单 疑似刷单", { k: 3 });
ok(hits.length > 0 && hits[0].clause.id === "PAF-01", "夜间下单查询 Top1 = PAF-01（实际 " + (hits[0] ? hits[0].clause.id : "无") + "）");

/* ---- 3. 类型过滤：types=["r3"] 只返回 r3 条款 ---- */
var r3hits = rag.retrieve("共享 IP 设备", { types: ["r3"], k: 5 });
var allR3 = r3hits.every(function (h) { return h.clause.applies_to.indexOf("r3") >= 0; });
ok(r3hits.length > 0 && allR3, "类型过滤仅返回 r3 条款（" + r3hits.map(function (h) { return h.clause.id; }).join(",") + "）");

/* ---- 4. 复核面板封装：按命中规则给引用 ---- */
var cite = rag.citeForAccount(["r1", "r3"], 3);
ok(cite.length >= 1 && cite.length <= 3, "citeForAccount 返回 1~3 条引用");
var hasR1orR3 = cite.some(function (h) {
  return h.clause.applies_to.indexOf("r1") >= 0 || h.clause.applies_to.indexOf("r3") >= 0;
});
ok(hasR1orR3, "引用包含 r1/r3 相关条款");

/* ---- 5. 证据导出封装 ---- */
var byId = rag.byIds(["PAF-08", "PAF-10"]);
ok(byId.length === 2 && byId[0].id === "PAF-08", "byIds 精确取回条款");
ok(rag.citeIds([{ clause: byId[0] }])[0] === "PAF-08", "citeIds 输出条款号");
ok(rag.citeText([{ clause: byId[1] }]).indexOf("PAF-10") === 0, "citeText 输出'编号+标题'");

/* ---- 6. 确定性：同输入同输出 ---- */
var a1 = rag.retrieve("阈值 调整 留痕", { k: 3 });
var a2 = rag.retrieve("阈值 调整 留痕", { k: 3 });
var same = JSON.stringify(a1.map(function (h) { return [h.clause.id, h.score]; })) ===
           JSON.stringify(a2.map(function (h) { return [h.clause.id, h.score]; }));
ok(same, "同查询两次结果完全一致（确定性）");

/* ---- 7. 开支条款包：独立装载，互不污染 ---- */
var n2 = rag.index(expensePack);
ok(n2 === expensePack.length, "开支条款包装载 " + n2 + "/" + expensePack.length);
var invHits = rag.retrieve("发票 抬头 税号 不一致", { k: 2 });
ok(invHits.length > 0 && invHits[0].clause.id === "EXP-INV-01", "抬头税号查询 Top1 = EXP-INV-01（实际 " + (invHits[0] ? invHits[0].clause.id : "无") + "）");
var limHits = rag.retrieve("资金 支付 双签 红线", { k: 2 });
ok(limHits.length > 0 && limHits[0].clause.id === "EXP-LIM-01", "红线查询 Top1 = EXP-LIM-01（实际 " + (limHits[0] ? limHits[0].clause.id : "无") + "）");
var outHits = rag.retrieve("外包 跨项目 重复 计费", { k: 2 });
ok(outHits.length > 0 && outHits[0].clause.id === "EXP-OUT-01", "跨项目重复查询 Top1 = EXP-OUT-01（实际 " + (outHits[0] ? outHits[0].clause.id : "无") + "）");

/* ---- 8. 参数化通道：机器可读参数抽查 ---- */
var trv = rag.byIds(["EXP-TRV-01"])[0];
ok(trv.param.cap_per_night === 500, "EXP-TRV-01 参数化 cap_per_night=500（规则引擎直接可用）");
var lim = rag.byIds(["EXP-LIM-02"])[0];
ok(lim.param.threshold === 50000, "EXP-LIM-02 红线阈值 50000");

/* ---- 9. 四条红线完备性 ---- */
var redlines = expensePack.filter(function (c) { return c.applies_to.indexOf("redline") >= 0; });
ok(redlines.length === 4, "红线条款恰好 4 条（实际 " + redlines.length + "）");

console.log(fails === 0 ? "\nALL PASS ✓" : "\n" + fails + " 项失败 ✗");
process.exit(fails === 0 ? 0 : 1);
