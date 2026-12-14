/* policy.js — 条款包：平台反舞弊与交易审计（Sentinel 现有演示域）
 * 契约 = 《Sentinel-EX 规格说明书》v0.1 §4.2，阈值与 engine.js THRESH/WEIGHTS 逐条对应。
 * schema: {id, title, text, applies_to[], param{}, keywords[], version}
 * param 为机器可读参数（确定性通道）；text 为人类可读条款原文（LLM 引用通道）。
 */
(function () {
  "use strict";

  var PACK = [
    { id: "PAF-01", title: "夜间集中下单", applies_to: ["r1"], param: { min_orders: 5, window_days: 7 }, version: "2026-12-14",
      text: "账户在任意 7 天滑动窗口内，00:00–05:59 时段订单数达到 5 单及以上的，列为疑似刷单账户，触发夜间集中下单规则（R1）核查程序。",
      keywords: ["凌晨", "夜间", "爆发", "刷单"] },

    { id: "PAF-02", title: "新账户早期爆发", applies_to: ["r2"], param: { min_orders: 3, window_days: 7 }, version: "2026-12-14",
      text: "新注册账户在注册后 7 日内下单数达到 3 单及以上的，触发早期爆发规则（R2）核查程序，重点核验注册与交易行为的合理性。",
      keywords: ["注册", "新账户", "早期"] },

    { id: "PAF-03", title: "共享 IP 关联", applies_to: ["r3"], param: { min_accounts: 5 }, version: "2026-12-14",
      text: "同一 IP 关联账户数达到 5 个及以上的，认定该 IP 为高风险共享资源，触发共享资源规则（R3）核查程序。",
      keywords: ["IP", "共享", "资源"] },

    { id: "PAF-04", title: "共享设备关联", applies_to: ["r3"], param: { min_accounts: 3 }, version: "2026-12-14",
      text: "同一设备关联账户数达到 3 个及以上的，认定该设备为可疑共享资源，纳入 R3 核查；家庭共用设备等正常情形由人工复核环节排除。",
      keywords: ["设备", "共享", "家庭"] },

    { id: "PAF-05", title: "收货地址聚集", applies_to: ["r4"], param: { min_accounts: 5 }, version: "2026-12-14",
      text: "同一收货地址关联账户数达到 5 个及以上的，触发地址聚集规则（R4）核查程序。",
      keywords: ["地址", "聚集", "收货"] },

    { id: "PAF-06", title: "重复金额模式", applies_to: ["r5"], param: { min_occurrences: 8, shared_accounts: 4, window_days: 7 }, version: "2026-12-14",
      text: "同一金额在 7 天滑动窗口内出现 8 次及以上，且该金额涉及账户中至少 4 个存在共享资源的，触发金额模式规则（R5）核查程序。",
      keywords: ["金额", "重复", "模式"] },

    { id: "PAF-07", title: "账户风险评分标准", applies_to: ["risk"], param: { weights: { r1: 3, r2: 2, r3: 2, r4: 2, r5: 2 }, high_risk: 4 }, version: "2026-12-14",
      text: "账户风险分 = R1×3 + R2~R5×2；风险分达到 4 分及以上的账户列为高风险账户，进入人工复核工作台。",
      keywords: ["评分", "权重", "高风险"] },

    { id: "PAF-08", title: "疑似团伙认定标准", applies_to: ["graph"], param: { min_accounts: 2, min_rules: 2 }, version: "2026-12-14",
      text: "在共享资源关系图中，同一连通分量内存在 2 个及以上账户、且其中 2 个及以上账户各命中 2 条规则的，认定为疑似刷单团伙，仅作线索移交专项核查。",
      keywords: ["团伙", "连通分量", "图谱"] },

    { id: "PAF-09", title: "阈值调整程序", applies_to: ["governance"], param: {}, version: "2026-12-14",
      text: "任何审计规则的阈值调整，均须在复核记录中留痕（调整人、时间、原值、新值、理由），并经二次复核确认后生效。",
      keywords: ["阈值", "调整", "留痕", "滑块"] },

    { id: "PAF-10", title: "人工复核留痕要素", applies_to: ["review"], param: { fields: ["结论", "操作人", "时间", "备注"] }, version: "2026-12-14",
      text: "人工复核结论分为确认、排除、待查三类；每条复核记录必须包含复核结论、操作人、复核时间与备注四项要素，缺一不可。",
      keywords: ["复核", "留痕", "操作人", "结论"] },

    { id: "PAF-11", title: "证据链导出要求", applies_to: ["evidence", "review"], param: { format: "CSV" }, version: "2026-12-14",
      text: "复核记录应支持一键导出为 CSV 证据文件，字段应涵盖账户标识、命中规则、复核结论、操作人与时间，作为审计证据链的组成部分。",
      keywords: ["导出", "证据", "CSV", "证据链"] },

    { id: "PAF-12", title: "误报排除程序", applies_to: ["review"], param: {}, version: "2026-12-14",
      text: "将账户判为排除（误报）的，操作人必须在备注中写明排除理由；排除记录与确认记录同等保存，用于规则阈值的后续校准。",
      keywords: ["误报", "排除", "理由", "降噪"] },

    { id: "PAF-13", title: "待查事项管理", applies_to: ["review"], param: {}, version: "2026-12-14",
      text: "复核状态为待查的事项应定期清理并跟踪至结论，不得长期挂起；连续两个复核周期未处理的，升级至专项核查。",
      keywords: ["待查", "挂起", "升级"] },

    { id: "PAF-14", title: "合成数据与可复现要求", applies_to: ["governance", "data"], param: { seed: 42, ground_truth: true }, version: "2026-12-14",
      text: "演示与验证所用数据一律为种子固定的合成数据，并随附真值表用于规则精度验证；任何运行结果应可通过固定种子完整复现。",
      keywords: ["合成", "种子", "真值", "复现"] },

    { id: "PAF-15", title: "个人信息与隐私边界", applies_to: ["ethics", "data"], param: {}, version: "2026-12-14",
      text: "审计演示与工具验证过程中不得使用真实交易数据与真实个人信息；涉及个人信息的字段应在进入分析环境前完成脱敏。",
      keywords: ["隐私", "脱敏", "个人信息"] },

    { id: "PAF-16", title: "共享资源证据使用限度", applies_to: ["graph", "review"], param: {}, version: "2026-12-14",
      text: "共享 IP、设备、地址等资源关联仅作为筛查线索，不得作为认定刷单行为的唯一依据；最终认定必须结合订单行为特征并由人工复核作出。",
      keywords: ["证据", "限度", "线索", "认定"] },

    { id: "PAF-17", title: "审计轨迹保存期限", applies_to: ["governance"], param: { retention_years: 3 }, version: "2026-12-14",
      text: "规则命中记录、复核记录及证据导出文件的保存期限不少于 3 年，保存期间应可按账户、按时间完整检索。",
      keywords: ["轨迹", "保存", "期限"] },

    { id: "PAF-18", title: "高风险账户分级处置", applies_to: ["escalation", "risk"], param: {}, version: "2026-12-14",
      text: "高风险账户应分级处置：命中的规则数越多、团伙关联越密切的，越级移交专项核查；仅触及单一规则且存在合理解释的，留待常规复核。",
      keywords: ["分级", "处置", "专项"] },

    { id: "PAF-19", title: "规则与模型版本记录", applies_to: ["governance"], param: {}, version: "2026-12-14",
      text: "每次批量计算与证据导出，应记录所使用的规则版本与模型版本；版本信息不可篡改并随证据链一并保存。",
      keywords: ["版本", "记录", "模型", "规则"] },

    { id: "PAF-20", title: "条款引用与解释责任", applies_to: ["review", "evidence"], param: {}, version: "2026-12-14",
      text: "系统给出的每条风险提示，应附带所依据的制度条款编号与原文；条款引用仅为解释性信息，最终裁量权属于人工复核人。",
      keywords: ["条款", "引用", "解释", "裁量"] }
  ];

  if (typeof module !== "undefined" && module.exports) { module.exports = { packs: { fraud: PACK } }; }
  if (typeof window !== "undefined") { window.PolicyLib = { packs: { fraud: PACK }, version: "2026-12-14" }; }
})();
