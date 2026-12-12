// 多平台热榜每日邮件：读取别人维护的榜单仓库里的公开 JSON 数据，汇总后发邮件
// 引入 Node.js 内置 https 模块，用于请求 GitHub API 和 CDN
const https = require('https');
// 引入 Nodemailer，用于发送邮件
const nodemailer = require('nodemailer');

// 数据源仓库：cxyfreedom/website-hot-hub，数据按 raw/<平台>/<日期>.json 存储
const SOURCE_REPO = 'cxyfreedom/website-hot-hub';
// 要汇总的平台列表（只选这个仓库里当前活跃更新的平台）
const PLATFORMS = [
  { id: 'douyin', name: '抖音热榜' }, // 抖音
  { id: 'juejin', name: '掘金热门' }, // 掘金
  { id: '36kr', name: '36氪热点' }, // 36氪
  { id: 'kuaishou', name: '快手热榜' }, // 快手
  { id: 'weread', name: '微信读书' }, // 微信读书
  { id: 'guba', name: '东财股吧热帖' } // 东财股吧（HTML抓取）
];
// 每个平台取前 N 条
const TOP_N = 10;

// 创建邮件发送器，凭据从环境变量读取
const mailer = nodemailer.createTransport({
  host: 'smtp.qq.com', // QQ 邮箱 SMTP 服务器
  port: 465, // SSL 端口
  secure: true, // 启用 SSL
  auth: {
    user: process.env.MAIL_USER || '649498886@qq.com', // 发件人
    pass: process.env.MAIL_PASS || '' // 授权码
  }
});

// 通用 HTTPS GET 请求封装，返回字符串
function httpGet(url) {
  return new Promise((resolve, reject) => {
    // 发起 GET 请求
    https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0', // 伪装浏览器
        'Accept': 'application/json' // 接受 JSON
      }
    }, (res) => {
      let data = ''; // 累积响应
      res.setEncoding('utf8'); // UTF-8 编码
      res.on('data', (c) => data += c); // 累加数据
      res.on('end', () => {
        // HTTP 重定向时跟随（GitHub API 有时会重定向）
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          httpGet(res.headers.location).then(resolve, reject); // 递归跟随
        } else {
          resolve(data); // 返回数据
        }
      });
    }).on('error', reject); // 网络错误
  });
}

// 获取某个平台最新的数据文件日期（通过 GitHub API 列目录）
async function getLatestDate(platformId) {
  // 调用 GitHub contents API 列出该平台目录下所有文件
  const url = `https://api.github.com/repos/${SOURCE_REPO}/contents/raw/${platformId}`;
  const data = await httpGet(url); // 请求目录列表
  const files = JSON.parse(data); // 解析 JSON
  if (!Array.isArray(files)) return null; // 不是数组说明出错
  // 提取所有 YYYY-MM-DD.json 文件名并排序，取最后一个（最新）
  const dates = files
    .map(f => f.name) // 取文件名
    .filter(n => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)) // 只保留日期 json
    .sort(); // 字典序即日期序
  return dates.length ? dates[dates.length - 1].replace('.json', '') : null; // 返回最新日期
}

// 读取某个平台指定日期的榜单 JSON
async function fetchHotList(platformId, date) {
  // 股吧是 HTML 页面抓取，走专用分支
  if (platformId === 'guba') {
    // 请求上证指数股吧热帖列表页（服务端渲染，标题在 HTML 里）
    const url = 'https://guba.eastmoney.com/list,zssh000001.html';
    const html = await httpGet(url); // 获取原始 HTML（httpGet 返回原始字符串）
    // 用正则提取所有帖子链接，格式 <a data-postid="xxx" href="/news,zssh000001,xxx.html">标题</a>
    const re = /<a data-postid="\d+" data-posttype="\d+" href="\/news,zssh000001,\d+\.html">([^<]+)<\/a>/g;
    const items = []; // 存放提取的帖子
    let m; // 保存匹配结果
    while ((m = re.exec(html)) !== null) items.push({ title: m[1], url: 'https://guba.eastmoney.com/news,zssh000001,' + m[0].match(/\d+/)[0] + '.html' });
    return items; // 返回帖子数组
  }
  // 其他平台通过 jsDelivr CDN 直读 JSON 文件
  const url = `https://cdn.jsdelivr.net/gh/${SOURCE_REPO}@main/raw/${platformId}/${date}.json`;
  const data = await httpGet(url); // 请求文件
  return JSON.parse(data); // 解析为数组
}

// 主函数：汇总所有平台并发送邮件
async function main() {
  // 检查授权码
  if (!process.env.MAIL_PASS) {
    console.error('错误：未配置 MAIL_PASS 环境变量');
    process.exit(1);
  }
  // 收集所有平台的邮件正文片段
  const sections = []; // 存放各平台文本
  let successCount = 0; // 成功平台计数
  // 遍历每个平台
  for (const p of PLATFORMS) {
    try {
      // 股吧是实时抓取，没有存档日期；其他平台先取最新日期
      const date = p.id === 'guba' ? null : await getLatestDate(p.id);
      if (p.id !== 'guba' && !date) throw new Error('无数据文件'); // 非股吧且无数据则跳过
      const items = await fetchHotList(p.id, date); // 读取榜单
      // 生成该平台的文本段落：标题 + 前 N 条
      const lines = items.slice(0, TOP_N).map((item, i) =>
        `${i + 1}. ${item.title}\n   ${item.url}` // 序号、标题、链接
      ).join('\n');
      // 加入邮件正文片段，标注数据日期
      sections.push(`【${p.name}】${date ? '数据日期：' + date : '实时抓取'}\n${lines}`); // 段落
      successCount++; // 成功计数加一
      console.log(`✓ ${p.name}：${items.length} 条（${date || '实时'}）`); // 日志
    } catch (err) {
      // 单个平台失败不影响整体
      console.log(`✗ ${p.name}：${err.message}`); // 错误日志
    }
  }
  // 所有平台都失败则报错退出
  if (successCount === 0) {
    console.error('错误：所有平台数据获取失败');
    process.exit(1);
  }
  // 拼接完整邮件正文
  const text = sections.join('\n\n──────────\n\n'); // 用分隔线连接各平台
  const today = new Date().toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }); // 北京时间日期
  // 发送邮件
  const info = await mailer.sendMail({
    from: '"多平台热榜机器人" <649498886@qq.com>', // 发件人
    to: process.env.MAIL_TO || '649498886@qq.com', // 收件人
    subject: `全网热榜 ${today}（${successCount} 个平台）`, // 标题
    text: text // 正文
  });
  console.log(`邮件发送成功：${info.messageId}，共 ${successCount} 个平台`); // 成功日志
}

// 执行主函数并捕获异常
main().catch((e) => {
  console.error('执行失败：', e.message);
  process.exit(1);
});
