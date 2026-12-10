# Puff 上线配置清单（登录 / 云同步 / 订阅）

> 所有原生插件（本地提醒、语音输入、Google 登录、RevenueCat）都已写进 `package.json`，GitHub Actions 打包时会自动安装并编译进 APK。用户下载 App 后什么都不用装。

代码已经写好，下面这些需要你在各个后台完成（每一步只做一次）。

## 1. 部署后端（Cloudflare Worker）

**推荐：用 GitHub Actions 一键部署**（不用在电脑上装任何东西）

1. Cloudflare 后台 → 右上角头像 → My Profile → API Tokens → Create Token → 选模板「Edit Cloudflare Workers」，再在权限里加一行 **Account / D1 / Edit** → 创建，复制 Token
2. Cloudflare 后台首页右侧（或 Workers & Pages 页面）复制 **Account ID**
3. GitHub 仓库 → Settings → Secrets and variables → Actions → New repository secret，添加：
   - `CLOUDFLARE_API_TOKEN`：第 1 步的 Token
   - `CLOUDFLARE_ACCOUNT_ID`：第 2 步的 Account ID
   - `GOOGLE_CLIENT_IDS`（可选，第 2 节拿到后再加）：Web 和 Android Client ID，逗号分隔
   - `REVENUECAT_WEBHOOK_SECRET`（可选）：随便一串长随机字符，第 4 节要填同一个值
4. Actions → 「Deploy backend (Cloudflare Worker)」→ Run workflow
   它会自动：更新数据库（新增 Google 登录、云同步、每日额度、会员档位）→ 部署后端 → 检查服务是否正常

以后改了 `GOOGLE_CLIENT_IDS` 等配置，重新运行一次即可。

**备选：在自己电脑上部署**

```bash
cd cloudflare-worker
npm install
npx wrangler d1 migrations apply dreamey-db --remote
npx wrangler deploy
```

后端变量（在 `wrangler.jsonc` 的 vars 里，一般不用改）：`FREE_DAILY_CHATS`（免费每天对话轮数，默认 20）、`PAID_DAILY_CAP`（付费防滥用上限，默认 300）。`JWT_SECRET`、`OPENAI_API_KEY` 沿用你原来设置的，不用动。

## 2. Google 登录

1. Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID：
   - 类型 **Web application** → 得到 Web Client ID
   - 类型 **Android** → 包名 `com.shaygu.puff`，SHA-1 填你**发布签名**的指纹（Play Console → 应用完整性 → 应用签名密钥证书；本地调试包再加一个 debug 指纹）
2. 把 Web Client ID 填到 `puff-cloud.js` 顶部 `CLOUD_CONFIG.googleWebClientId`
3. 两个 Client ID 用逗号连起来，填到 GitHub 的 `GOOGLE_CLIENT_IDS` secret，然后重新运行一次部署
4. 原生插件 `@capgo/capacitor-social-login`（8.7.x，对应 Capacitor 8）已经写在 `package.json` 里，打包时自动安装，不用手动操作。

## 3. Google Play 订阅商品

Play Console → 获利 → 订阅，创建 6 个商品（ID 必须和 `puff-redesign.js` 里 `PUFF_CONFIG.products` 一致）：

| 商品 ID | 档位 | 价格（美区 / 中文区） |
|---|---|---|
| `puff_plus_monthly` | Plus 月付 | $6.99 / ¥25 |
| `puff_plus_quarterly` | Plus 季付 | $16.99 / ¥58 |
| `puff_plus_yearly` | Plus 年付 | $34.99 / ¥128 |
| `puff_pro_monthly` | Pro 月付 | $11.99 / ¥45 |
| `puff_pro_quarterly` | Pro 季付 | $29.99 / ¥108 |
| `puff_pro_yearly` | Pro 年付 | $59.99 / ¥228 |

只给**两个年付商品**加 3 天免费试用（月付、季付不带试用，引导用户选年付）。其他地区可以用 Play Console 的自动换算，或按当地购买力单独设置。页面上显示的价格在 `PUFF_CONFIG.prices` 里改。

## 4. RevenueCat

1. 新建项目，连接 Google Play，导入上面 6 个商品
2. 建两个 Entitlement：`plus`（挂全部 6 个商品）、`pro`（只挂 Pro 的 3 个商品）
3. 建一个 Offering（current），把 6 个商品放进去
4. Integrations → Webhooks：URL 填 `https://<你的 worker 域名>/v1/webhooks/revenuecat`，Authorization 填你设的 `REVENUECAT_WEBHOOK_SECRET`
5. 复制 **Google Play 公共 SDK Key** 填到 `puff-cloud.js` 的 `CLOUD_CONFIG.revenueCatAndroidKey`
6. 插件 `@revenuecat/purchases-capacitor`（15.x）已经写在 `package.json` 里，打包时自动安装。

App 里用户的 RevenueCat ID 是 `puff_<用户 id>`，后端靠它识别是谁付了钱。

## 5. 语音输入（对话页麦克风按钮）

插件 `@capacitor-community/speech-recognition`（8.0.x）已经写在 `package.json` 里，打包时自动安装。

Android 需要麦克风权限，插件会自动加到 AndroidManifest；首次点麦克风时会弹出授权。没装插件时，网页版会用浏览器自带的语音识别，不支持的设备会提示"暂时不支持语音输入"。

## 6. 正式版签名（上传 Google Play 用）

Google Play 只接受签名过的 AAB 文件。签名密钥只需要创建一次，**一定要备份好，丢了就再也没法更新这个 App**。

1. 在任意一台装了 Java 的电脑上运行（Android Studio 自带 Java；也可以用 Android Studio 菜单 Build → Generate Signed Bundle → Create new 图形界面创建）：
   ```bash
   keytool -genkeypair -v -keystore puff-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
   按提示设置密码，记住它。
2. 把文件转成一行文字：
   - Mac / Linux：`base64 -i puff-upload.jks | tr -d '\n' > keystore.base64.txt`
   - Windows PowerShell：`[Convert]::ToBase64String([IO.File]::ReadAllBytes("puff-upload.jks")) > keystore.base64.txt`
3. GitHub 仓库 → Settings → Secrets and variables → Actions，添加 4 个 secret：
   - `ANDROID_KEYSTORE_BASE64`：keystore.base64.txt 里的全部内容
   - `ANDROID_KEYSTORE_PASSWORD`：密钥库密码
   - `ANDROID_KEY_ALIAS`：`upload`
   - `ANDROID_KEY_PASSWORD`：密钥密码（如果和上面一样就填一样的）
4. Actions → 「Build release AAB (Google Play)」→ Run workflow，完成后在 Artifacts 下载 `Puff-release-aab`，上传到 Play Console。
5. 第一次上传时，Play Console 会提示开启「Play 应用签名」，选默认即可。之后在 Play Console → 测试和发布 → 应用完整性 里，复制「应用签名密钥证书」的 **SHA-1**，填到 Google Cloud 的 Android OAuth 客户端（第 2 节）——否则正式版的 Google 登录会失败。

每次上传新版本，`versionCode` 都必须比上次大：运行工作流时在 version_code 里填一个更大的数字即可（当前是 20）。

## 7. 隐私政策 / 用户协议

页面已经写好：`legal/privacy.html`（隐私政策）、`legal/terms.html`（用户协议）、`legal/delete-account.html`（账号删除说明），中英双语，已打包进 App。

上线前你需要：
1. 把三个页面里黄色高亮的 **[请填写你的联系邮箱]** 换成你的邮箱。
2. 让它们有一个公开网址给 Play Console 用。最简单：GitHub 仓库 → Settings → Pages → Source 选 `Deploy from a branch`，分支选 `main`、目录 `/ (root)` → 保存。几分钟后网址是：
   - 隐私政策：`https://shayshayla932.github.io/dreamy/legal/privacy.html`
   - 账号删除：`https://shayshayla932.github.io/dreamy/legal/delete-account.html`
3. 「数据安全」表单的填写答案见 `docs/store/STORE_LISTING.md`。

（这些文本是按 App 实际的数据处理方式写的，但我不是律师；如果面向欧盟等地区，建议请专业人士过目。）

## 数据同步是怎么工作的

- 没登录时，数据只在手机本地。
- 登录（Google 或邮箱）后，本地数据和云端数据会**合并**：日记、历史肯定语按条合并，练习记录取较大值，显化档案按字段合并，不会互相覆盖丢失。
- 之后每次有改动，4 秒后自动上传；切到后台、回到前台时也会同步。另一台手机改过的内容，回到 App 时会自动拉下来。
- API Key、登录凭证这类敏感信息**永远不会上传**；自定义的大图片背景只保存在本机。
