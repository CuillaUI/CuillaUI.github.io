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
      const statusCode = res.statusCode;
      if (statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${statusCode}：远程服务器返回非 200 状态`));
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', (err) => reject(new Error(`网络请求失败：${err.message}`)));
  });
}

async function main() {
  // 检查环境变量，分别提示缺失哪个
  const missing = [];
  if (!process.env.MAIL_USER) missing.push('MAIL_USER');
  if (!process.env.MAIL_PASS) missing.push('MAIL_PASS');
  if (!process.env.MAIL_TO) missing.push('MAIL_TO');
  if (missing.length > 0) {
    console.error('错误：缺少以下环境变量（Secrets）：' + missing.join(', ') + '，请在 GitHub 仓库 Settings → Secrets and variables → Actions 中补充');
    process.exit(1);
  }
  console.log('环境变量检查通过，开始抓取远程配置...');

  let yamlText;
  try {
    yamlText = await fetchClashYaml();
  } catch (err) {
    console.error('错误：抓取 clash.yaml 失败 - ' + err.message);
    process.exit(1);
  }

  if (!yamlText || yamlText.trim().length === 0) {
    console.error('错误：抓取到的 clash.yaml 内容为空，可能是远程地址失效或返回了空页面');
    process.exit(1);
  }
  console.log(`抓取成功，内容长度：${yamlText.length} 字符`);

  const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
  const text = `Clash 代理配置自动转发\n来源：${REMOTE_URL}\n抓取时间（北京时间）：${now}\n\n---\n${yamlText}`;

  try {
    const info = await mailer.sendMail({
      from: '"Clash 配置机器人" <' + process.env.MAIL_USER + '>',
      to: process.env.MAIL_TO,
      subject: `Clash 代理配置 ${now}`,
      text: text
    });
    console.log(`邮件发送成功，消息 ID：${info.messageId}`);
  } catch (err) {
    console.error('错误：邮件发送失败 - ' + err.message);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('未捕获异常：' + (err && err.message ? err.message : String(err)));
  process.exit(1);
});
