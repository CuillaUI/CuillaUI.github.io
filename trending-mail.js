// 引入 Node.js 内置 https 模块，用于抓取 GitHub Trending 页面
const https = require('https');
// 引入 Nodemailer 库，用于通过 QQ 邮箱 SMTP 发送邮件
const nodemailer = require('nodemailer');

// 创建邮件发送器，使用 QQ 邮箱 SMTP 服务器
// 授权码优先从环境变量读取（GitHub Actions 里配置为 Secrets），避免明文入库
const mailer = nodemailer.createTransport({
  host: 'smtp.qq.com', // QQ 邮箱 SMTP 服务器地址
  port: 465, // SSL 加密端口
  secure: true, // 465 端口必须启用 SSL
  auth: {
    user: process.env.MAIL_USER || '649498886@qq.com', // 发件人邮箱
    pass: process.env.MAIL_PASS || '' // 授权码，从 Secrets 注入
  }
});

// 抓取 GitHub Trending 榜单的 Promise 封装函数
function fetchTrending() {
  // 返回一个 Promise，便于用 async/await 处理异步抓取
  return new Promise((resolve, reject) => {
    // 向 GitHub Trending 发起 HTTPS 请求，伪装浏览器 User-Agent 防止被拦截
    https.get('https://github.com/trending', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml' // 声明接受 HTML 页面
      }
    }, (res) => {
      let html = ''; // 累积接收到的 HTML 内容
      res.setEncoding('utf8'); // 设置响应编码为 UTF-8
      res.on('data', (chunk) => html += chunk); // 每收到一段数据就累加
      res.on('end', () => resolve(html)); // 接收完毕后返回完整 HTML
    }).on('error', (err) => reject(err)); // 网络错误时拒绝 Promise
  });
}

// 解析 Trending HTML 页面，提取仓库信息数组
function parseTrending(html) {
  const items = []; // 存放解析结果
  // 用正则匹配每个仓库条目的 article 标签
  const re = /<article[^>]*class="[^"]*Box-row[^"]*"[\s\S]*?<\/article>/gi;
  let m; // 保存正则匹配结果
  // 遍历所有匹配到的仓库条目
  while ((m = re.exec(html)) !== null) {
    const article = m[0]; // 当前条目的 HTML 片段
    // 提取 owner/repo 形式的仓库链接
    const link = article.match(/href="\/([^/"]+\/[^"/]+)"/);
    // 提取仓库描述文本
    const desc = article.match(/<p[^>]*class="[^"]*"[^>]*>([\s\S]*?)<\/p>/);
    // 提取今日新增 star 数
    const stars = article.match(/([\d,]+)\s+stars today/i);
    // 只有成功提取到仓库链接才加入结果数组
    if (link) {
      items.push({
        fullName: link[1], // 仓库全名 owner/repo
        url: 'https://github.com/' + link[1], // 仓库完整链接
        description: desc ? desc[1].replace(/<[^>]*>/g, '').trim() : '', // 去除 HTML 标签的描述
        starsToday: stars ? stars[1] : '' // 今日新增 star 数
      });
    }
  }
  return items; // 返回解析出的仓库数组
}

// 把英文描述翻译成中文：优先用 Google 免费翻译接口，失败则返回 null
// 不引入新依赖，只用 Node 内置 fetch（Node 18+，GitHub Actions 用 Node 20）
async function translateToZh(text) {
  if (!text) return null; // 空描述不翻译
  try {
    const q = encodeURIComponent(text); // 把中文/特殊字符编码进 URL
    const res = await fetch(`https://translate.googleapis.com/translate_a/t?client=gtx&sl=auto&tl=zh-CN&q=${q}`); // 调用 Google 免费翻译接口
    if (!res.ok) throw new Error('翻译接口返回状态 ' + res.status); // 非 2xx 当作失败
    const data = await res.json(); // 解析翻译返回的 JSON
    // 响应形如 [[["中文","原文",...],...],"auto",...]，取第一个译文
    const cn = data && data[0] && data[0][0] && data[0][0][0];
    return cn || null; // 没译文时返回 null
  } catch (e) {
    console.error('翻译失败，保留英文：' + text.slice(0, 40) + '... 错误：' + e.message); // 翻译失败不影响发邮件
    return null; // 失败时返回 null，正文里不显示中文释义
  }
}

// 主函数：抓取榜单并发送邮件
async function main() {
  // 检查授权码是否配置，未配置则直接报错退出
  if (!process.env.MAIL_PASS) {
    console.error('错误：未配置 MAIL_PASS 环境变量（QQ 邮箱授权码）');
    process.exit(1);
  }
  // 抓取 GitHub Trending 页面 HTML
  const html = await fetchTrending();
  // 解析出仓库列表
  const items = parseTrending(html);
  // 如果没解析到数据，报错退出
  if (items.length === 0) {
    console.error('错误：未抓取到任何榜单数据，可能是 GitHub 页面结构变化');
    process.exit(1);
  }
  // 生成邮件正文，以纯文本形式列出前 20 个仓库（英文描述+中文释义）
  const text = (await Promise.all(items.slice(0, 20).map(async (item, i) => {
    const zh = await translateToZh(item.description); // 把项目简介翻译成中文，失败时为 null
    return `${i + 1}. ${item.fullName}${item.starsToday ? ' (+' + item.starsToday + ' stars)' : ''}\n   ${item.description}${zh ? '\n   中文释义：' + zh : ''}\n   ${item.url}`;
  }))).join('\n\n');
  // 获取今天的日期字符串，用于邮件标题
  const today = new Date().toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' });
  // 调用邮件发送器发送邮件
  const info = await mailer.sendMail({
    from: '"GitHub 上升榜机器人" <649498886@qq.com>', // 发件人显示名称
    to: process.env.MAIL_TO || '649498886@qq.com', // 收件人邮箱
    subject: `GitHub 上升榜 ${today}（共 ${items.length} 个项目）`, // 邮件标题
    text: text // 邮件正文
  });
  // 输出发送成功日志
  console.log(`邮件发送成功，消息 ID：${info.messageId}，共 ${items.length} 个项目`);
}

// 执行主函数，捕获异常并输出错误信息
main().catch((err) => {
  console.error('执行失败：', err.message);
  process.exit(1);
});
