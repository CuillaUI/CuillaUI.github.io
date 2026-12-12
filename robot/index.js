// 引入 Node.js 内置 https 模块，用于抓取 GitHub 页面
const https = require('https');
// 引入 Express 框架，用于搭建 Web 服务
const express = require('express');
// 引入 Nodemailer，用于通过 QQ 邮箱 SMTP 发送邮件
const nodemailer = require('nodemailer');
// 创建 Express 应用实例
const app = express();
// 解析 JSON 请求体
app.use(express.json());
// 创建邮件发送器，使用 QQ 邮箱 SMTP 服务器，授权码从环境变量读取
const mailer = nodemailer.createTransport({
  host: 'smtp.qq.com', // QQ 邮箱 SMTP 服务器地址
  port: 465, // SSL 加密端口
  secure: true, // 465 端口必须启用 SSL
  auth: {
    user: '649498886@qq.com', // 发件人邮箱
    pass: process.env.QQ_MAIL_AUTH_CODE || 'eitkzhjdrohqbeij' // 授权码，未设置时用内置授权码
  }
});
// 全局对象保存 GitHub Trending 抓取结果
const trend = { items: [], lastUpdate: null, error: null };
// 抓取 GitHub Trending 榜单的函数
function fetchTrend() {
  // 向 GitHub Trending 页面发起 HTTPS 请求，伪装浏览器 User-Agent
  https.get('https://github.com/trending', { headers: { 'User-Agent': 'Mozilla/5.0' } }, res => {
    let html = ''; // 累积接收到的 HTML 内容
    res.setEncoding('utf8'); // 设置编码为 UTF-8
    res.on('data', c => html += c); // 每收到一段数据就累加
    res.on('end', () => {
      // 用正则匹配每个仓库条目 article 标签
      const re = /<article[^>]*class="[^"]*Box-row[^"]*"[\s\S]*?<\/article>/gi;
      const items = []; // 存放解析出的仓库数组
      let m; // 保存正则匹配结果
      while ((m = re.exec(html)) !== null) {
        // 提取仓库的 owner/repo 链接
        const link = m[0].match(/href="\/([^\/"]+\/[^\/"]+)"/);
        // 提取仓库描述文本
        const desc = m[0].match(/<p[^>]*class="[^"]*"[^>]*>([\s\S]*?)<\/p>/);
        if (link) items.push({
          fullName: link[1], // 仓库全名 owner/repo
          url: 'https://github.com/' + link[1], // 仓库完整链接
          description: desc ? desc[1].replace(/<[^>]*>/g, '').trim() : '' // 去除 HTML 标签后的描述
        });
      }
      trend.items = items; // 更新全局数据
      trend.lastUpdate = new Date().toISOString(); // 记录更新时间
      trend.error = null; // 清空错误信息
      console.log('抓取 Trending 成功：' + items.length + ' 条'); // 输出成功日志
    });
  }).on('error', e => {
    trend.error = e.message; // 记录请求错误
    console.error('抓取失败：' + e.message); // 输出错误日志
  });
}
// 设置定时任务，每小时自动抓取一次上升榜
setInterval(fetchTrend, 60 * 60 * 1000);
// 服务启动时立即抓取一次，保证首次访问有数据
fetchTrend();
// 首页：列出所有功能入口
app.get('/', (req, res) => {
  res.send('<h2>CuillaUI 机器人已上线</h2><p><a href="/monitor">GitHub 上升榜</a> | <a href="/mail">发邮件</a> | <a href="/chat?msg=你好">聊天</a> | <a href="/time">时间</a></p>');
});
// 聊天接口：通过 ?msg= 传入消息，返回知识库回复
app.get('/chat', (req, res) => {
  const q = req.query.msg || ''; // 获取用户消息
  const kb = { '你好': '你好！我是你的个人机器人，正在 enzonic 免费服务器上运行。', '帮助': '/chat 聊天 /time 时间 /monitor 上升榜 /mail 发邮件', '再见': '再见！' }; // 内置知识库
  res.json({ user: q, bot: kb[q] || '抱歉，发送"帮助"查看可用命令。', time: new Date().toLocaleString('zh-CN') }); // 返回 JSON
});
// 时间接口：返回服务器当前时间
app.get('/time', (req, res) => res.json({ serverTime: new Date().toLocaleString('zh-CN') }));
// GitHub 上升榜页面：以列表形式展示抓取到的仓库
app.get('/monitor', (req, res) => {
  const list = trend.items.map((x, i) => '<li><a href="' + x.url + '">' + (i + 1) + '. ' + x.fullName + '</a>' + (x.description ? '<br><small>' + x.description + '</small>' : '') + '</li>').join(''); // 生成列表项 HTML
  res.send('<h2>GitHub 上升榜</h2><p>更新：' + (trend.lastUpdate || '暂无') + '</p><ul>' + (list || '<li>抓取中，请稍后刷新</li>') + '</ul><a href="/">返回</a>'); // 返回完整页面
});
// 上升榜 API：以 JSON 返回抓取数据
app.get('/api/monitor', (req, res) => res.json({ success: !trend.error, count: trend.items.length, lastUpdate: trend.lastUpdate, data: trend.items }));
// 发邮件页面：提供简单表单
app.get('/mail', (req, res) => {
  res.send('<h2>发送邮件</h2><form action="/api/send-mail"><p>收件人<input name="to" value="649498886@qq.com"></p><p>主题<input name="subject" value="测试邮件"></p><p>内容<textarea name="text">你好！这是来自 enzonic 机器人的邮件。</textarea></p><button type="submit">发送</button></form><a href="/">返回</a>');
});
// 发邮件 API：调用 nodemailer 发送邮件
app.get('/api/send-mail', async (req, res) => {
  const { to, subject, text } = req.query; // 从查询参数读取邮件信息
  if (!to || !subject || !text) return res.json({ success: false, error: '缺少参数' }); // 参数校验
  try {
    const info = await mailer.sendMail({ from: '"CuillaUI机器人" <649498886@qq.com>', to, subject, text }); // 发送邮件
    res.json({ success: true, messageId: info.messageId }); // 返回成功结果
  } catch (e) {
    res.json({ success: false, error: e.message }); // 返回失败原因
  }
});
// 监听 enzonic 分配的端口，本地开发时回退到 3000
app.listen(process.env.PORT || 3000, () => console.log('机器人已启动，端口：' + (process.env.PORT || 3000)));
