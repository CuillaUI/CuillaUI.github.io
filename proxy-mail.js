// 引入 Node.js 内置 https 模块，用于抓取远程 clash.yaml 配置文件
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
    user: process.env.MAIL_USER || '', // 发件人邮箱，从环境变量读取
    pass: process.env.MAIL_PASS || '' // 授权码，从环境变量读取
  }
});

// 远程 clash 配置文件地址，由用户提供
const REMOTE_URL = 'https://sunmiao4458.github.io/free-proxy-airport/clash.yaml';

// 抓取远程 clash.yaml 内容的 Promise 封装函数
function fetchClashYaml() {
  // 返回一个 Promise，便于用 async/await 处理异步抓取
  return new Promise((resolve, reject) => {
    // 向远程 URL 发起 HTTPS 请求，伪装浏览器 User-Agent 防止被服务器拦截
    https.get(REMOTE_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
        'Accept': 'text/plain,application/yaml,text/yaml,*/*' // 声明接受纯文本/YAML 内容
      }
    }, (res) => {
      let data = ''; // 累积接收到的 YAML 内容
      res.setEncoding('utf8'); // 设置响应编码为 UTF-8
      res.on('data', (chunk) => data += chunk); // 每收到一段数据就累加
      res.on('end', () => resolve(data)); // 接收完毕后返回完整 YAML 字符串
    }).on('error', (err) => reject(err)); // 网络错误时拒绝 Promise
  });
}

// 主函数：抓取 clash 配置并发送邮件
async function main() {
  // 检查邮箱凭据是否都已配置，缺失则直接报错退出
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS || !process.env.MAIL_TO) {
    console.error('错误：未配置 MAIL_USER/MAIL_PASS/MAIL_PASS 环境变量（QQ 邮箱账号、授权码、收件人）');
    process.exit(1);
  }
  // 抓取远程 clash.yaml 内容
  const yamlText = await fetchClashYaml();
  // 如果抓取到空内容，报错退出
  if (!yamlText || yamlText.trim().length === 0) {
    console.error('错误：抓取到的 clash.yaml 内容为空，可能是远程地址失效或网络问题');
    process.exit(1);
  }
  // 获取北京时间日期字符串，用于邮件标题
  const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
  // 生成邮件正文：先说明来源和抓取时间，再追加完整 YAML 内容
  const text = `Clash 代理配置自动转发\n来源：${REMOTE_URL}\n抓取时间（北京时间）：${now}\n\n---\n${yamlText}`;
  // 调用邮件发送器发送邮件
  const info = await mailer.sendMail({
    from: '"Clash 配置机器人" <' + process.env.MAIL_USER + '>', // 发件人显示名称
    to: process.env.MAIL_TO, // 收件人邮箱
    subject: `Clash 代理配置 ${now}`, // 邮件标题带时间
    text: text // 邮件正文为纯文本 YAML 内容
  });
  // 输出发送成功日志
  console.log(`邮件发送成功，消息 ID：${info.messageId}，配置内容长度：${yamlText.length} 字符`);
}

// 执行主函数，捕获异常并输出错误信息
main().catch((err) => {
  console.error('执行失败：', err.message);
  process.exit(1);
});
