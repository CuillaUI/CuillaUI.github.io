// 引入 Node.js 内置 https 模块，用于抓取远程 clash.yaml 配置文件
const https = require('https');
// 引入 Nodemailer 库，用于通过 QQ 邮箱 SMTP 发送邮件
const nodemailer = require('nodemailer');

// 创建邮件发送器，使用 QQ 邮箱 SMTP 服务器
const mailer = nodemailer.createTransport({
  host: 'smtp.qq.com',
  port: 465,
  secure: true,
  auth: {
    user: process.env.MAIL_USER || '',
    pass: process.env.MAIL_PASS || ''
  }
});

const REMOTE_URL = 'https://sunmiao4458.github.io/free-proxy-airport/clash.yaml';

function fetchClashYaml() {
  return new Promise((resolve, reject) => {
    https.get(REMOTE_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
        'Accept': 'text/plain,application/yaml,text/yaml,*/*'
      }
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', (err) => reject(err));
  });
}

async function main() {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS || !process.env.MAIL_TO) {
    console.error('错误：未配置 MAIL_USER/MAIL_PASS/MAIL_TO 环境变量');
    process.exit(1);
  }
  const yamlText = await fetchClashYaml();
  if (!yamlText || yamlText.trim().length === 0) {
    console.error('错误：抓取到的 clash.yaml 内容为空');
    process.exit(1);
  }
  const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
  const text = `Clash 代理配置自动转发\n来源：${REMOTE_URL}\n抓取时间（北京时间）：${now}\n\n---\n${yamlText}`;
  const info = await mailer.sendMail({
    from: '"Clash 配置机器人" <' + process.env.MAIL_USER + '>',
    to: process.env.MAIL_TO,
    subject: `Clash 代理配置 ${now}`,
    text: text
  });
  console.log(`邮件发送成功，消息 ID：${info.messageId}，配置内容长度：${yamlText.length} 字符`);
}

main().catch((err) => {
  console.error('执行失败：', err.message);
  process.exit(1);
});
