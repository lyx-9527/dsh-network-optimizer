/**
 * 站点表自检：github / pokecatch / common / steam / poe 五组都要能被正确切分，且关键规格不退化。
 * 把「域名清单 / 探测路径 / 判定码 / 候选池」当成契约来钉，防止以后改一处漏一处。
 */
import assert from 'node:assert/strict';
import { __testing as T } from '../lib/index.js';

let pass = 0;
const check = (label, fn) => {
  fn();
  pass += 1;
  console.log(`PASS  ${label}`);
};

check('五个站点都在', () => {
  assert.deepEqual(Object.keys(T.SITES).sort(), ['common', 'github', 'poe', 'pokecatch', 'steam']);
  assert.equal(T.SITES.github.domains.length, 10);
  assert.equal(T.SITES.pokecatch.domains.length, 5);
  assert.equal(T.SITES.common.domains.length, 7);
  assert.equal(T.SITES.steam.domains.length, 9);
  assert.equal(T.SITES.poe.domains.length, 9);
});

check('域名表覆盖五个站点的全部域名', () => {
  const all = Object.values(T.SITES)
    .flatMap((site) => site.domains)
    .sort();
  assert.deepEqual(Object.keys(T.DOMAINS).sort(), all);
});

check('siteOf 正确归类', () => {
  assert.equal(T.siteOf('github.com'), 'github');
  assert.equal(T.siteOf('raw.githubusercontent.com'), 'github');
  assert.equal(T.siteOf('pokecatch-online.app'), 'pokecatch');
  assert.equal(T.siteOf('qglircqqrtgdvxawisoz.supabase.co'), 'pokecatch');
  assert.equal(T.siteOf('cdn.akamai.steamstatic.com'), 'steam');
  assert.equal(T.siteOf('steamcdn-a.akamaihd.net'), 'steam');
  assert.equal(T.siteOf('pathofexile2.com'), 'poe');
  assert.equal(T.siteOf('web.poecdn.com'), 'poe');
  assert.equal(T.siteOf('eeeeeeeedison.github.io'), 'poe');
  // 未知域名归到 unknown，不会被扫（sanitizeSites 会把它丢掉）
  assert.equal(T.siteOf('unknown.example.com'), 'unknown');
  assert.deepEqual(T.sanitizeSites(['unknown']), []);
});

check('站点筛选：空=全部，指定=只扫那一个，非法值被丢弃', () => {
  assert.equal(T.activeDomains({}).length, 40);
  assert.equal(T.activeDomains({ sites: [] }).length, 40);
  assert.deepEqual(T.activeDomains({ sites: ['pokecatch'] }).sort(), [...T.SITES.pokecatch.domains].sort());
  assert.equal(T.activeDomains({ sites: ['github'] }).length, 10);
  assert.deepEqual(T.activeDomains({ sites: ['steam'] }).sort(), [...T.SITES.steam.domains].sort());
  assert.deepEqual(T.activeDomains({ sites: ['poe'] }).sort(), [...T.SITES.poe.domains].sort());
  assert.deepEqual(T.sanitizeSites(['github', 'nope', 'pokecatch']), ['github', 'pokecatch']);
  assert.deepEqual(T.sanitizeSites(['common']), ['common']);
  assert.deepEqual(T.sanitizeSites(['steam']), ['steam']);
  assert.deepEqual(T.sanitizeSites(['poe']), ['poe']);
  assert.equal(T.activeDomains({ sites: ['common'] }).length, 7);
  assert.deepEqual(T.sanitizeSites('github'), []);
  assert.deepEqual(T.sanitizeSites(['github', 'github']), ['github']);
});

check('key 域名的探测规格是实测得到的，不是猜的', () => {
  // 云镜分流根路径必然超时，只有这个脚本路径回 200
  assert.equal(T.DOMAINS['static.cloudflareinsights.com'].path, '/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js');
  assert.deepEqual(T.DOMAINS['static.cloudflareinsights.com'].okCodes, [200]);
  // supabase 根路径正常响应就是 404
  assert.deepEqual(T.DOMAINS['qglircqqrtgdvxawisoz.supabase.co'].okCodes, [404]);
  // 主站必须 200，ph 的 301 不算成功
  assert.deepEqual(T.DOMAINS['pokecatch-online.app'].okCodes, [200]);
  assert.deepEqual(T.DOMAINS['github.com'].okCodes, [200]);
  assert.deepEqual(T.DOMAINS['codeload.github.com'].okCodes, [200, 301, 302]);
});

check('CF 候选池：IPv4 合法且不重复', () => {
  assert.ok(T.CF_POOL.length >= 10, `pool too small: ${T.CF_POOL.length}`);
  const set = new Set(T.CF_POOL);
  assert.equal(set.size, T.CF_POOL.length, 'pool has duplicates');
  for (const ip of T.CF_POOL) {
    assert.match(ip, /^(\d{1,3}\.){3}\d{1,3}$/);
    for (const part of ip.split('.')) assert.ok(Number(part) >= 0 && Number(part) <= 255, ip);
  }
});

check('通用源规格（实测：npm/cdnjs 走 CF，pypi/jsdelivr 走 Fastly，unpkg 只认自己两个 IP）', () => {
  assert.equal(T.DOMAINS['registry.npmjs.org'].path, '/-/ping');
  assert.deepEqual(T.DOMAINS['unpkg.com'].pool, ['104.18.0.22', '104.18.1.22']);
  assert.deepEqual(T.DOMAINS['pypi.org'].pool, ['151.101.0.223', '151.101.64.223', '151.101.128.223', '151.101.192.223']);
  assert.deepEqual(T.DOMAINS['cdn.jsdelivr.net'].pool, ['151.101.1.229', '151.101.65.229', '151.101.129.229', '151.101.193.229']);
  assert.deepEqual(T.DOMAINS['files.pythonhosted.org'].okCodes, [200, 302]);
  assert.deepEqual(T.DOMAINS['hf-mirror.com'].pool, ['104.250.143.18', '104.250.143.19']);
  // huggingface.co 是 SNI 级阻断，hosts 无效，绝不能进表
  assert.equal(T.DOMAINS['huggingface.co'], undefined);
});

check('CF 站点都用同一份池子', () => {
  for (const domain of ['pokecatch-online.app', 'www.pokecatch-online.app', 'static.cloudflareinsights.com']) {
    assert.deepEqual(T.DOMAINS[domain].pool, T.CF_POOL, domain);
  }
  assert.deepEqual(T.DOMAINS['pokecatch-online.netlify.app'].pool, ['52.74.6.109', '13.215.239.219']);
});

check('Steam 站点规格（实测：全走 Akamai/Fastly 静态 CDN，SNI 阻断的域名绝不收录）', () => {
  // 下载域名按真实图片资源探测，根路径没什么意义
  assert.equal(T.DOMAINS['cdn.akamai.steamstatic.com'].path, '/steam/apps/10/header.jpg');
  assert.deepEqual(T.DOMAINS['steamcdn-a.akamaihd.net'].pool, ['23.220.71.199', '23.220.71.206', '23.220.71.173', '23.220.71.147']);
  assert.deepEqual(T.DOMAINS['cdn.fastly.steamstatic.com'].pool, ['140.248.167.52']);
  // login/help 根路径会 302，算正常
  assert.deepEqual(T.DOMAINS['login.steampowered.com'].okCodes, [200, 301, 302, 404]);
  // 三个 SNI 级阻断域名：换任何 IP 都超时/RST，hosts 救不了，绝不能进表
  for (const dead of ['store.steampowered.com', 'steamcommunity.com', 'api.steampowered.com']) {
    assert.equal(T.DOMAINS[dead], undefined, `${dead} 是 SNI 阻断，不该收录`);
  }
});

check('POE 站点规格（实测：官网走 CF、下载 CDN 走 Akamai、指南走 GitHub Pages；SNI 阻断域名不收录）', () => {
  assert.equal(T.DOMAINS['pathofexile2.com'].path, '/');
  assert.deepEqual(T.DOMAINS['pathofexile2.com'].okCodes, [200]);
  for (const d of ['pathofexile2.com', 'www.pathofexile2.com', 'pathofexile.com', 'www.pathofexile.com', 'pathofexile.tw', 'www.pathofexile.tw']) {
    assert.deepEqual(T.DOMAINS[d].pool, T.CF_POOL, `${d} 应共用 CF_POOL`);
  }
  assert.deepEqual(T.DOMAINS['web.poecdn.com'].pool, ['23.220.251.136', '23.220.251.134']);
  assert.deepEqual(T.DOMAINS['patch.poecdn.com'].pool, ['23.60.96.136', '23.60.96.162']);
  assert.equal(T.DOMAINS['eeeeeeeedison.github.io'].path, '/pokecatch-online-guide/guide/progression-teams');
  assert.deepEqual(T.DOMAINS['eeeeeeeedison.github.io'].pool, ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153']);
  // poe.com / steamcommunity.com 是 SNI 级阻断，换任何 IP 都 ConnectionReset，绝不能收录
  for (const dead of ['poe.com', 'steamcommunity.com']) {
    assert.equal(T.DOMAINS[dead], undefined, `${dead} 是 SNI 阻断，不该收录`);
  }
});

console.log(`\n${pass}/${pass} passed`);
