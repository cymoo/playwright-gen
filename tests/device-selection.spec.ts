import { test, expect } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Session } from '../src/browser';
import { renderTest } from '../src/codegen';
import { configForDescription, writeRuntime } from '../src/config';
import { makeTools } from '../src/engine';
import { runPlaywright } from '../src/runner';
import { Trajectory } from '../src/trajectory';

const toolOptions = { toolCallId: 'test', messages: [], context: undefined };

function devicePicker(sn: string, reverse = false): string {
  const options = [sn, 'SN-OTHER'];
  if (reverse) options.reverse();
  return `
    <button onclick="document.querySelector('#devices').hidden = false">Please select device</button>
    <div id="devices" data-testid="devices" hidden>
      <div data-testid="items">
        ${options.map(value => `<div tabindex="0" onclick="document.querySelector('output').value = this.innerText.trim();
          document.querySelector('#devices').hidden = true; document.querySelector('#result').hidden = false">
          <span>${value}</span><span hidden>${value}</span>
        </div>`).join('')}
      </div>
    </div>
    <section id="result" aria-label="Selected device" hidden><h2>Application to profile</h2>
      <div data-testid="current-device"><div tabindex="0"><output></output></div></div>
    </section>
  `;
}

test('自定义下拉的外层节点同时包含 SN 时，选择可见选项并换参回放', async ({ page }) => {
  test.setTimeout(60_000);
  const root = join(process.cwd(), 'output');
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, 'device-picker-'));
  try {
    const html = join(dir, 'devices.html');
    writeFileSync(html, devicePicker('SN-A'));
    const target = { mode: 'web' as const, url: pathToFileURL(html).href };
    const config = { params: { deviceSn: 'SN-A' }, rules: {} };
    const description = '在 Please select device 选择 ${deviceSn}，等待 Application to profile 出现';
    const session = new Session(target, { headless: true, ...config });
    session.page = page;
    await session.goto(target.url);
    await session.snapshot();
    const traj = new Trajectory();
    traj.add({ kind: 'goto', url: target.url });
    const flag = { done: false, summary: '', rejects: 0 };
    const tools = makeTools({ session, traj, flag, config, description, mark: traj.steps.length,
      runDir: dir, needsAssert: true, vision: false });
    await tools.click.execute!({ target: 'Please select device' }, toolOptions);
    expect(await tools.select_option.execute!({ target: 'Please select device', value: '${deviceSn}' }, toolOptions)).toContain('只接受原生');
    const snapshot = session.snapshot.bind(session);
    session.snapshot = async () => { throw new Error('snapshot interrupted'); };
    expect(await tools.click.execute!({ target: '${deviceSn}' }, toolOptions)).toContain('已记录');
    session.snapshot = snapshot;
    expect(await tools.step_done.execute!({ summary: '已选择' }, toolOptions)).toContain('尚未做任何断言');
    await tools.wait_for.execute!({ target: 'Application to profile', timeout_seconds: 1 }, toolOptions);
    expect(await tools.assert_visible.execute!({ target: '${deviceSn}' }, toolOptions)).toContain('断言通过');
    expect(await tools.assert_text.execute!({ target: 'Application to profile', text: '${deviceSn}', container_role: 'region' }, toolOptions)).toContain('断言通过');
    await expect(page.locator('output')).toHaveText('SN-A');
    await tools.step_done.execute!({ summary: '已选择设备并等待应用区域' }, toolOptions);
    expect(flag.done).toBe(true);
    expect(traj.steps[2]).toEqual({ kind: 'click', target: { kind: 'text', text: '${deviceSn}', exact: true, visible: true } });
    const spec = join(dir, 'device.spec.ts');
    const code = renderTest(traj, { testName: '设备连接', description, target });
    expect(code).not.toContain('SN-A');
    writeFileSync(spec, code);
    writeRuntime(dir);
    writeFileSync(html, devicePicker('SN-B', true));
    const result = await runPlaywright(spec, 25000, { deviceSn: 'SN-B' });
    expect(result.passed, result.output).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('保留 reuse.json 时也能按字面 SN 选择；真正同名的选项须限定角色或范围', async ({ page }) => {
  const config = configForDescription('选择 SN-A', { params: { deviceSn: 'SN-A' }, rules: {} });
  const session = new Session({ mode: 'web', url: 'about:blank' }, { headless: true, ...config });
  session.page = page;
  await page.setContent(devicePicker('SN-A'));
  await session.snapshot();
  await session.click('Please select device');
  await session.snapshot();
  await session.click('SN-A');
  await expect(page.locator('output')).toHaveText('SN-A');

  await page.setContent('<button>SN-A</button><div role="option" onclick="this.setAttribute(\'aria-selected\', \'true\')">SN-A</div>');
  await session.snapshot();
  await expect(session.click('SN-A')).rejects.toThrow('匹配到多个');
  expect(await session.click('SN-A', 'option')).toEqual({ kind: 'role', role: 'option', name: 'SN-A', exact: true });
  await expect(page.getByRole('option')).toHaveAttribute('aria-selected', 'true');
  await page.locator('[role=option]').evaluate(el => el.after(el.cloneNode(true)));
  await expect(session.click('SN-A', 'option')).rejects.toThrow('必须唯一匹配');
});

function remoteDevicePicker(sn: string, temporaryTitle: boolean, reverse = false, textLabel = true) {
  const options = [sn, 'SN-OTHER'];
  if (reverse) options.reverse();
  return `
    <div title="Please select device" onclick="document.querySelector('#popup').hidden = false">
      <div tabindex="0">Please select device<span>${sn}</span></div>
    </div>
    <!-- Like a portalled menu, the options are siblings of the trigger wrappers. -->
    <div id="popup" hidden>
      ${options.map(value => `<div ${temporaryTitle ? `title="${value}"` : ''} onclick="
        document.querySelector('output').value = '${value}';
        document.querySelector('#popup').hidden = true;
        document.querySelector('section').hidden = false">
        <span>${textLabel ? value : 'USB device'}</span><span>USB</span>
      </div>`).join('')}
    </div>
    <section aria-label="Connected device" hidden><h2>Application to profile</h2><output></output></section>
  `;
}

for (const parameterized of [true, false]) {
  test(`独立弹出的设备列表可按${parameterized ? '参数' : '字面 SN 的 ref'}选择并回放，冷启动选项没有 title`, async ({ page }) => {
    test.setTimeout(60_000);
    const root = join(process.cwd(), 'output');
    mkdirSync(root, { recursive: true });
    const dir = mkdtempSync(join(root, 'device-portal-'));
    try {
      const html = join(dir, 'fixture.html');
      const target = { mode: 'web' as const, url: pathToFileURL(html).href };
      const sn = 'SN-A';
      const identity = parameterized ? '${deviceSn}' : sn;
      const description = `在 Please select device 选择 ${identity}，等待 Application to profile 出现`;
      const config = configForDescription(description, { params: { deviceSn: sn }, rules: {} });
      writeFileSync(html, remoteDevicePicker(sn, true));
      const session = new Session(target, { headless: true, ...config });
      session.page = page;
      await session.goto(target.url);
      await session.snapshot();
      const traj = new Trajectory();
      traj.add({ kind: 'goto', url: target.url });
      const flag = { done: false, summary: '', rejects: 0 };
      const tools = makeTools({ session, traj, flag, config, description, mark: 1,
        runDir: dir, needsAssert: true, vision: false });
      await tools.click.execute!({ target: 'e1' }, toolOptions);
      const choice = parameterized ? identity : await page.getByTitle(sn, { exact: true }).getAttribute('data-pwref');
      expect(await tools.click.execute!({ target: choice }, toolOptions)).toContain('已点击');
      expect(traj.steps[2]).toEqual({ kind: 'click', target: { kind: 'text', text: identity, exact: true, visible: true, scope: '#popup' } });
      if (parameterized) {
        expect(await tools.wait_for.execute!({ target: sn }, toolOptions)).toContain('本次调用未执行');
        expect(await tools.step_done.execute!({ summary: '已选择' }, toolOptions)).toContain('尚未做任何断言');
      }
      expect(await tools.assert_visible.execute!({ target: 'Application to profile' }, toolOptions)).toContain('断言通过');
      expect(await tools.assert_text.execute!({ target: 'Application to profile', text: identity, container_role: 'region' }, toolOptions))
        .toContain('断言通过');
      await tools.step_done.execute!({ summary: '已连接设备' }, toolOptions);
      expect(flag.done).toBe(true);
      const spec = join(dir, 'device.spec.ts');
      const code = renderTest(traj, { testName: '连接设备', description, target });
      if (parameterized) expect(code).not.toContain(sn);
      expect(code).not.toContain(`getByTitle('${sn}'`);
      writeFileSync(spec, code);
      writeRuntime(dir);
      const next = parameterized ? 'SN-B' : sn;
      writeFileSync(html, remoteDevicePicker(next, false, true));
      const result = await runPlaywright(spec, 25000, parameterized ? { deviceSn: next } : {});
      expect(result.passed, result.output).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test('参数化选项的 SN 仅出现在 title 时，用可见的精确 title 定位', async ({ page }) => {
  const session = new Session({ mode: 'web', url: 'about:blank' }, { headless: true, params: { deviceSn: 'SN-A' } });
  session.page = page;
  const markup = remoteDevicePicker('SN-A', true, false, false);
  await page.setContent(markup + '<div title="SN-A" hidden>过期设备</div>');
  await session.snapshot();
  await session.click('e1');
  await session.snapshot();
  expect(await session.click('${deviceSn}')).toEqual({ kind: 'title', text: '${deviceSn}', visible: true });
  await expect(page.locator('output')).toHaveText('SN-A');
  await session.click('e1');
  await page.locator('#popup').evaluate(el => {
    el.append(el.querySelector('[title="SN-A"]')!.cloneNode(true));
  });
  await session.snapshot();
  await expect(session.click('${deviceSn}')).rejects.toThrow('匹配多个');
});

test('首次快照中的真实主文档导航会重试，并只返回新文档的 ref', async ({ page }) => {
  const start = 'http://pwgen.test/start';
  const ready = 'http://pwgen.test/ready';
  await page.route('http://pwgen.test/*', route => route.fulfill({
    contentType: 'text/html',
    body: route.request().url() === start
      ? '<title>启动</title><button>旧按钮</button>'
      : '<title>已就绪</title><button>Record trace</button>',
  }));
  await page.goto(start);
  const session = new Session({ mode: 'web', url: start }, { headless: true });
  session.page = page;
  const evaluate = page.evaluate.bind(page);
  page.evaluate = (async () => {
    page.evaluate = evaluate;
    const error = await evaluate(url => new Promise<never>(() => { window.location.assign(url); }), ready)
      .catch((failure: unknown) => failure);
    expect(String(error)).toContain('Execution context was destroyed');
    throw error;
  }) as typeof page.evaluate;
  const snapshot = await session.snapshot();
  expect(snapshot).toContain(ready);
  expect(snapshot).toContain('e1  button  "Record trace"');
  expect(snapshot).not.toContain('旧按钮');
  expect(await session.click('e1')).toMatchObject({ kind: 'role', name: 'Record trace' });
});
