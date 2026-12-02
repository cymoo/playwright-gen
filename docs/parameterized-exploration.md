# 加入参数后生成卡住：定位与处理

## 设备列表独立弹出，或重启后缺少选项 title（0.3.3）

0.3.2 的反馈显示，`${deviceSn}` 已传入探索，但下拉框外层节点把提示与 SN 拼成同一个名字。选项若挂在不相邻的弹出列表，外层节点与实际选项不在同一 DOM 分支。0.3.3 可用可见精确选项文本或已验证的 title 定位该选项。控件与列表同时显示 SN 时，可用唯一弹出列表的语义或稳定标识限定文本定位。可以用该定位验证同一选项时，生成脚本优先记录文本，以覆盖启动后没有 title 的情况。

若只看到 `step_done` 的失败摘要，可在 `exploration_roundN.jsonl` 里查看前一条被拒绝的 `wait_for` 输入。探测时误把 SN 样例值写进 `wait_for` 会在执行前被拒绝。随后仍可验证描述要求的 `Application to profile` 并完成该步骤。

Windows cmd 下用 `${deviceSn}` 引用参数，配置里的值只填写 SN 本身。字面 SN 也直接写 SN 本身。日志若已显示 `[回放]`，说明探索已完成，排查时查看对应 `replay_roundN.log` 的第一个失败动作。

## Graphics Profiler 新版设备下拉框（0.3.2）

反馈中的 0.3.0 日志显示同一设备目标命中多个可交互节点，模型还尝试把设备号拼成容器的完整名称。新版下拉框显示独立的 SN 选项。展开后可按唯一可见的完整选项文本点击，或在 ARIA 角色明确时通过 `click` 的 `role` 指定 `option` 等角色。原生 `<select>` 才使用 `select_option`，并将控件和选项分别传给 `target` 与 `value`。跨不同分支的重名项仍须通过角色或定位规则限定。

可继续用 `--config reuse.json`，描述既可引用 `${deviceSn}`，也可直接写 SN。直接写 SN 且未通过规则引用 `deviceSn` 时，探索不会加载该参数。建议准确写出连接信号，例如“点击 Record trace，展开 Please select device，选择 `${deviceSn}` 对应的选项，等待 Application to profile 出现”。选择操作、所需断言和 clean-replay 均通过后才报告生成成功。

换 exe 路径后，截图中的 `Execution context was destroyed` 发生在初始页面快照阶段。启动期间的主文档导航会触发有时限的快照重试。操作执行成功后的快照失败会单独报告，避免模型重做已经记录的操作。

同类页面结构已用 Chromium 验证。现场若仍失败，可用 `initial_state_roundN.txt` 确认启动后的页面，用 `exploration_roundN.jsonl` 对照选择、断言和 `step_done`。截图只显示最近的工具错误，无法还原那次肉眼看到选中后的完整轨迹。

## 后续工具日志确认的问题（0.2.2 修复）

用户在 0.2.1 上首次探索完成六步但回放失败，第二轮在步骤1耗尽预算。第二轮完整工具日志已经确认：**包名参数替换正常，应用选择也成功，失败的是定位和断言范围**。

点击 `${vkPackageName}` 后，ARIA 中 `Application to profile` 所在 listitem 的当前值已经从原 GLES 应用变为目标 Vulkan 包名；搜索结果中的 strong 节点也保留该包名。因此两个匹配分别位于已选摘要和搜索结果，不能仅通过过滤隐藏节点解决。

| 日志现象 | 原因 | 0.2.2 处理 |
| --- | --- | --- |
| `assert_text("Application to profile", "${vkPackageName}")` 收到的文本只有标题 | `getByText` 命中标题 div，包名在相邻节点 | 新增显式 `container_role: "listitem"`，定位唯一包含标题的列表项并验证内容；不会自动扩大到祖先 |
| 全页精确包名匹配返回 2 | 已选摘要与搜索结果都可见 | 提示验证已选区域，拒绝任选第一项；搜索到但没有选中仍不能通过 |
| 设备下拉框已传 `${deviceSn}` 仍报写死样例值 | 手写快照名称把 label 内的 select 选项串进了名称 | 提取 label 文本时排除内嵌表单控件，再以 Playwright 校验实际目标 |
| `fill("Click to search", …)` 找不到，ref 填写却成功 | 寻址只比较名称，漏掉已有 placeholder | 无名称匹配时回退到 placeholder，快照展示该提示 |
| `@device` 的 record-panel 范围不存在 | 未引用的示例规则仍暴露给模型，诱导其尝试 | 只暴露描述明确引用的规则；不要把示例选择器当作真实 DOM |
| 首次只显示“回放失败”，随后短脚本覆盖完整脚本 | 错误摘要和各轮产物未保存完整 | 显示回放错误，保存完整日志和各轮源码，保留进度最多的主 spec |

第一次回放的具体错误栈尚未提供，不能仅凭第二轮日志断言两次失败完全同源。重新启动 Electron 也不自动清空磁盘状态；日志中重新连接后仍出现上次的 GLES 应用。因此步骤应明确设置和验证目标状态，不能假定每次启动都没有已选应用。

## 0.2.2 应用选择示例

使用 0.2.2 重新生成，并先用下方最小配置，仅保留三个参数。将第一步写清楚：

```text
步骤1：点击 Record trace，在 Target device 选择 ${deviceSn}，等待 Application to profile 出现。在应用搜索框 Click to search 输入 ${vkPackageName}，等待搜索结果后选择对应应用。在包含标题 Application to profile 的列表项内验证当前所选包名为 ${vkPackageName}。
```

模型对应的验证工具输入为：

```json
{"target":"Application to profile","text":"${vkPackageName}","container_role":"listitem"}
```

第5步选择 GLES 应用时也采用相同的列表项验证，将参数改为 `${glPackageName}`。这里的角色和标题来自用户提供的 ARIA；不要照搬未出现的 testid。

若仍失败，优先查看 `replay_round1.log` 中的具体失败行，并与 `test_generated.round1.ts`、`exploration_round1.jsonl` 对照。每轮源文件都保留；最后失败的 `test_generated.spec.ts` 保存完成步骤最多的一轮，但不代表已通过回放。不要用增加尝试次数代替修正定位范围。

本地回归使用同类 DOM：标题和值为兄弟节点，选择后搜索结果仍可见。测试覆盖实际工具调用、生成脚本换设备/包名回放，以及“只搜索到却未选中”和“重复标题多行”的失败检查。尚未验证真实 Windows Graphics Profiler、设备与完整六步录制。

## 最初截图能确认什么

失败发生在第 1 步的探索阶段，尚未进入 clean-replay。程序已经读入配置、保留 `${deviceSn}` 等引用并拆分出 6 步，所以当前证据不支持把问题归因于 JSON 语法或 shell 吞掉 `$`。日志里的占位符是有意保留的；实际操作时才用配置求值。

参数字段 `deviceSn`、`vkPackageName`、`glPackageName` 与描述对应。无参数版本要求任选设备/应用，参数版本要求选定设备号和包名，选择约束更强；前者通过不能证明后者指定的目标在页面上可定位。原日志只报告“步骤未完成”，不能证明是哪次工具调用触发，也不能证明设备号或包名不存在。

## 已复现的代码缺陷（0.2.1 修复）

| 缺陷 | 为什么会卡住 | 修复 |
| --- | --- | --- |
| `${…}` 目标强制走 `getByText(value, { exact: true })` | 普通目标支持控件名称，但完整设备标签或 aria-label 中的 SN 未必是独立文本节点 | 从快照中的控件名称推导定位器，保留占位符，校验实际命中与记录一致 |
| ref 的第一个有效候选含样例值就立即抛错 | 例如设备下拉框的名称包含当前设备号，连展开控件都可能被禁止，即使该控件有稳定 testId | 跳过含样例值的候选，继续尝试稳定候选；禁止退化为无名称固定序号 |
| 所有工具失败都按工具名挂起，必须同名工具成功才能完成步骤 | 自定义下拉框先 select_option 失败，再 click 成功，仍被 step_done 要求重新执行 select_option | 普通操作失败允许换工具恢复，但必须成功记录替代操作；仅断言/观察不能跳过；写死参数值的拒绝仍须纠正，必需断言仍须满足 |
| 失败日志隐藏工具错误与完成驳回 | 看起来一直卡着，最后只剩重试耗尽 | 保存每轮工具日志，并在失败摘要显示具体错误 |

以上是最初截图阶段的复现，使用本地真实 Chromium 与工具调用测试。后续工具日志揭示的额外问题见上文；仓库没有用户的 Windows Graphics Profiler 二进制和设备。

## 现场先做这几步

1. 使用 0.2.2 修复代码，先验证连接设备和选择 Vulkan 应用，确认通过后再加入录制。不要先提高 MAX_STEPS 或 max-repairs；定位不匹配不会因此消失。
2. 配置先只保留三个实际参数。删除未使用的 inputFile/inputName 和示例 rules，以减少干扰。未在描述中使用 `@device` 不代表会自动应用该规则；示例 `[data-testid='record-panel']` 不是经过验证的应用结构，不能照搬。
3. 从实际设备列表核对 SN；确认应用列表或搜索输入是否支持完整包名。`com.test.triangleOHOS` 与 `triangleOHOS` 分别是包名和显示名，不能假定两者在 DOM 中相同。若只能按显示名选择，参数应改用实际显示名，或为真实包名搜索/选择入口定义规则。
4. 仍失败时读取本次输出目录的 `exploration_round1.jsonl`：搜索“操作失败”、`step_done` 和 `select_option`，查看当时工具输入和页面状态。日志中的最后一个失败原因与生成的未完成脚本一起用于定位；不要把未通过 clean-replay 的脚本作为成功产物。

最小配置（替换为当前环境的真实值；以下包名来自反馈，仍须确认已安装且可选择）：

```json
{
  "params": {
    "deviceSn": "从当前设备列表复制的SN",
    "vkPackageName": "com.samples.ndkvulkan",
    "glPackageName": "com.test.triangleOHOS"
  }
}
```

建议先验证的描述（前提是应用能按完整包名搜索或定位）：

```text
步骤1：点击 Record trace，在 Target device 选择 ${deviceSn} 对应的设备，等待 Application to profile 出现。
步骤2：在应用搜索框 Click to search 输入 ${vkPackageName}，等待结果后选择对应应用，在包含标题 Application to profile 的列表项中验证当前包名为 ${vkPackageName}。
```

如果应用提供包名搜索框，在步骤2明确写出“在应用搜索框输入 `${vkPackageName}`，等待结果后选择对应应用”。不要凭空要求不存在的控件。

Windows cmd 用双引号包住描述；PowerShell、bash、zsh 用单引号保护 `${…}`。本次截图的 `[计划]` 中已经出现完整占位符，暂不需要改 `$` 写法。

时间紧迫时可以暂用已验证成功的无参数描述且不传 `--config` 生成一次性脚本；这种产物不能保证更换设备号/包名后复用。参数化版本仍应验证同一脚本更换三个参数后的回放。

## 验证范围

- 三个缺陷均有修复前失败、修复后通过的回归。
- 真实浏览器中通过三个参数选择设备/Vulkan/GLES，使用实际操作轨迹生成脚本，替换三个值后运行同一脚本通过。
- 重名目标拒绝自动选第一个；含样例值的 ref 不降级为固定位置；固定输入不能靠后续参数化断言绕过。
- 参数化 role/label 使用完整名称精确匹配，无 nth 回退；同名后缀备选项重排并换参后仍选择正确目标。普通操作失败后直接完成或仅观察/断言会被拒绝，成功记录替代操作后才可完成。
- 类型检查与仓库完整测试通过。真实 Windows Electron 的 DOM、设备连接、应用安装状态及录制完成信号仍需要现场验证。
