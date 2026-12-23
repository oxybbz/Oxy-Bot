
const { createCanvas, loadImage } = require("canvas");
const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

const SILHOUETTE = ["143086968-2856368904622192", "silhouette", "default_profile", "profile_pic_default"];
function isBlankSilhouette(url) { return !url || SILHOUETTE.some((s) => String(url).toLowerCase().includes(s)); }

async function realAvatar(api, usersData, id, threadUser) {
  // 1) thread member info already carries the real thumb
  const tUrl = threadUser?.thumbSrc || threadUser?.thumbSrcBig || threadUser?.profilePictureUrl;
  if (!isBlankSilhouette(tUrl)) return tUrl;
  // 2) api.getUserInfo thumbSrc (same method as fixed slap.js)
  try {
    const info = await api.getUserInfo(id);
    const u = info?.[id] || info;
    const url = u?.thumbSrc || u?.thumbSrcBig || u?.profilePictureUrl || u?.profilePicture?.uri;
    if (!isBlankSilhouette(url)) return url;
  } catch {}
  // 3) usersData avatar, excluding the blank silhouette
  try {
    const url = await usersData.getAvatarUrl(id);
    if (!isBlankSilhouette(url)) return url;
  } catch {}
  return null;
}

async function loadAvatar(api, usersData, id, threadUser) {
  const url = await realAvatar(api, usersData, id, threadUser);
  if (!url) return null;
  try { return await loadImage(url); } catch {}
  try {
    const { data } = await axios.get(url, { responseType: "arraybuffer", timeout: 15000, headers: { "User-Agent": "Mozilla/5.0" } });
    return await loadImage(Buffer.from(data));
  } catch { return null; }
}


function fitName(ctx, name, maxWidth, fontSize) {
  let text = String(name || "User");
  ctx.font = `bold ${fontSize}px Arial, sans-serif`;
  while (text.length > 3 && ctx.measureText(text).width > maxWidth) text = text.slice(0, -2).trim();
  if (text !== String(name || "User")) text += "…";
  return text;
}

// ---- Old anime collage template, drawn locally (no external image API) ----
function seeded(n) { let s = n; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }

function drawNewspaper(ctx, W, H, variant) {
  ctx.fillStyle = variant === 2 ? "#d8cfdd" : "#c3d3df";
  ctx.fillRect(0, 0, W, H);
  const rnd = seeded(42);
  // faded newspaper columns
  for (let col = 0; col < 6; col++) {
    const x = col * 205 - 30;
    ctx.save();
    ctx.translate(x + 95, H / 2); ctx.rotate((rnd() - 0.5) * 0.05); ctx.translate(-(x + 95), -H / 2);
    ctx.globalAlpha = 0.5; ctx.fillStyle = "#eef1ee";
    ctx.fillRect(x, -30, 185, H + 60);
    ctx.globalAlpha = 0.55; ctx.fillStyle = "#7d8a93";
    for (let y = 18; y < H; y += 17) {
      const w = 120 + rnd() * 45;
      ctx.fillRect(x + 14, y, w, 5);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // soft vignette
  const g = ctx.createRadialGradient(W / 2, H / 2, 250, W / 2, H / 2, 820);
  g.addColorStop(0, "rgba(255,255,255,0.10)"); g.addColorStop(1, "rgba(40,60,80,0.20)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

function drawFlower(ctx, cx, cy, r, color) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.globalAlpha = 0.75;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.55, r * 0.34, a, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawHeartShape(ctx, cx, cy, size, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(size / 100, size / 100);
  ctx.beginPath();
  ctx.moveTo(0, 38);
  ctx.bezierCurveTo(-58, -2, -38, -52, 0, -24);
  ctx.bezierCurveTo(38, -52, 58, -2, 0, 38);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}

// Original chibi couple drawn with shapes, in the spirit of the old template.
function drawCouple(ctx) {
  const ink = "#23262b", skin = "#ffe0cb", skin2 = "#ffd3b8";
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  // girl long light hair behind
  ctx.beginPath();
  ctx.moveTo(128, 300);
  ctx.bezierCurveTo(105, 470, 120, 640, 165, 735);
  ctx.lineTo(330, 735);
  ctx.bezierCurveTo(355, 560, 345, 380, 310, 285);
  ctx.bezierCurveTo(265, 195, 160, 200, 128, 300);
  ctx.closePath();
  ctx.fillStyle = "#e9e0cf"; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.stroke();
  // girl body / sweater
  ctx.beginPath();
  ctx.moveTo(150, 735); ctx.bezierCurveTo(160, 580, 205, 505, 255, 490);
  ctx.bezierCurveTo(320, 505, 350, 590, 355, 735); ctx.closePath();
  ctx.fillStyle = "#f4f1ea"; ctx.fill(); ctx.stroke();
  // girl face
  ctx.beginPath(); ctx.ellipse(232, 368, 82, 92, 0, 0, Math.PI * 2);
  ctx.fillStyle = skin; ctx.fill(); ctx.stroke();
  // girl fringe
  ctx.beginPath();
  ctx.moveTo(150, 350);
  ctx.bezierCurveTo(155, 255, 215, 225, 255, 238);
  ctx.bezierCurveTo(310, 252, 322, 305, 314, 360);
  ctx.bezierCurveTo(292, 312, 268, 292, 240, 318);
  ctx.bezierCurveTo(215, 292, 185, 300, 172, 345);
  ctx.bezierCurveTo(162, 360, 152, 362, 150, 350);
  ctx.closePath(); ctx.fillStyle = "#efe6d4"; ctx.fill(); ctx.stroke();
  // girl closed happy eyes + mouth + blush
  ctx.strokeStyle = ink; ctx.lineWidth = 5;
  for (const ex of [198, 266]) { ctx.beginPath(); ctx.arc(ex, 382, 15, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(232, 420, 13, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  ctx.globalAlpha = 0.55; ctx.fillStyle = "#ff9db0";
  for (const bx of [172, 292]) { ctx.beginPath(); ctx.ellipse(bx, 414, 18, 10, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;

  // boy body / jacket
  ctx.beginPath();
  ctx.moveTo(300, 735); ctx.bezierCurveTo(310, 585, 350, 500, 425, 488);
  ctx.bezierCurveTo(505, 500, 545, 590, 552, 735); ctx.closePath();
  ctx.fillStyle = "#333a45"; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(392, 500); ctx.lineTo(462, 500); ctx.lineTo(442, 735); ctx.lineTo(408, 735); ctx.closePath();
  ctx.fillStyle = "#f7f7f5"; ctx.fill();
  // boy face
  ctx.beginPath(); ctx.ellipse(427, 372, 94, 102, 0, 0, Math.PI * 2);
  ctx.fillStyle = skin2; ctx.fill(); ctx.stroke();
  // boy spiky black hair
  ctx.beginPath();
  const spikes = [[338, 360], [330, 285], [368, 318], [372, 238], [410, 292], [438, 222], [462, 290], [505, 238], [500, 312], [532, 282], [516, 368], [486, 322], [452, 348], [420, 318], [386, 350], [360, 322]];
  ctx.moveTo(spikes[0][0], spikes[0][1]);
  for (const [x, y] of spikes.slice(1)) ctx.lineTo(x, y);
  ctx.closePath(); ctx.fillStyle = "#1d1f24"; ctx.fill(); ctx.stroke();
  // boy eyes, brows, open mouth, blush
  ctx.fillStyle = ink;
  for (const ex of [392, 462]) { ctx.beginPath(); ctx.ellipse(ex, 390, 10, 17, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#fff";
  for (const ex of [395, 465]) { ctx.beginPath(); ctx.arc(ex, 383, 3.5, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = ink; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(372, 362); ctx.lineTo(410, 356); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(444, 356); ctx.lineTo(482, 362); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(427, 442, 15, 20, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#8a3b46"; ctx.fill(); ctx.stroke();
  ctx.globalAlpha = 0.5; ctx.fillStyle = "#ff9db0";
  for (const bx of [356, 498]) { ctx.beginPath(); ctx.ellipse(bx, 428, 19, 10, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  // girl arm hugging across boy chest
  ctx.beginPath(); ctx.moveTo(285, 560); ctx.bezierCurveTo(370, 610, 455, 615, 525, 575);
  ctx.strokeStyle = "#f4f1ea"; ctx.lineWidth = 44; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(285, 560); ctx.bezierCurveTo(370, 610, 455, 615, 525, 575);
  ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.globalAlpha = 0.35; ctx.stroke(); ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(532, 572, 24, 0, Math.PI * 2);
  ctx.fillStyle = skin; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.stroke();
  // little hearts
  drawHeartShape(ctx, 112, 205, 44, "#ff5b7f");
  drawHeartShape(ctx, 585, 520, 38, "#ff5b7f");
  drawHeartShape(ctx, 92, 560, 32, "#ff8fab");
}

function drawBubble(ctx) {
  ctx.save();
  ctx.beginPath(); ctx.moveTo(520, 300); ctx.lineTo(462, 392); ctx.lineTo(548, 332); ctx.closePath();
  ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.beginPath(); ctx.ellipse(568, 222, 86, 104, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.strokeStyle = "#23262b"; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = "#23262b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "bold 34px Arial, sans-serif";
  ctx.fillText("SHE", 568, 172);
  ctx.fillText("IS", 568, 222);
  ctx.fillText("MINE", 568, 272);
  ctx.restore();
}

function drawPhotoFrame(ctx, img, name, cx, cy, w, h, angle) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.shadowColor = "rgba(30,45,60,0.45)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  const px = -w / 2 + 14, py = -h / 2 + 14, pw = w - 28, ph = h - 72;
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
  if (img) {
    const s = Math.max(pw / img.width, ph / img.height);
    ctx.drawImage(img, px + (pw - img.width * s) / 2, py + (ph - img.height * s) / 2, img.width * s, img.height * s);
  } else {
    // never a blank silhouette: coloured block with the first letter
    const colors = ["#e91e63", "#9c27b0", "#3f51b5", "#009688", "#ff5722", "#795548"];
    let hash = 0; for (const c of String(name || "?")) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
    ctx.fillStyle = colors[hash % colors.length]; ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = "#fff"; ctx.font = "bold 110px Arial, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(((name || "?").trim().charAt(0) || "?").toUpperCase(), 0, py + ph / 2);
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(35,38,43,0.25)"; ctx.lineWidth = 2; ctx.strokeRect(px, py, pw, ph);
  ctx.fillStyle = "#23262b"; ctx.font = "bold 30px Arial, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(fitName(ctx, name, w - 40, 30), 0, h / 2 - 30);
  ctx.restore();
}

function drawOldTemplate(ctx, img1, user1, img2, user2, badgeText, variant) {
  const W = 1200, H = 800;
  drawNewspaper(ctx, W, H, variant);
  drawFlower(ctx, 78, 84, 46, "#3d4a54");
  drawFlower(ctx, 150, 52, 30, "#3d4a54");
  drawFlower(ctx, 66, 716, 38, "#3d4a54");
  drawFlower(ctx, 1140, 742, 42, "#3d4a54");
  drawCouple(ctx);
  drawBubble(ctx);
  drawPhotoFrame(ctx, img1, user1.name, 902, 202, 392, 300, -0.028);
  drawPhotoFrame(ctx, img2, user2.name, 902, 578, 392, 300, 0.024);
  // heart badge between the two photos
  drawHeartShape(ctx, 688, 400, 118, "#ff2e63");
  ctx.save();
  ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "bold 34px Arial, sans-serif";
  ctx.fillText(badgeText, 688, 398);
  ctx.restore();
}

async function makePairImage(api, usersData, user1, user2, percentage, outputPath, variant = 1) {
  const [img1, img2] = await Promise.all([
    loadAvatar(api, usersData, user1.id, user1),
    loadAvatar(api, usersData, user2.id, user2)
  ]);
  const canvas = createCanvas(1200, 800);
  const ctx = canvas.getContext("2d");
  drawOldTemplate(ctx, img1, user1, img2, user2, percentage + "%", variant);
  fs.writeFileSync(outputPath, canvas.toBuffer("image/png"));
}


module.exports = {
        config: {
                name: "pair2",
                version: "5.9",
                author: "Excited OVI",
                countDown: 10,
                role: 0,
                description: {
                        bn: "গ্রুপের মেম্বারদের মধ্যে আপনার পারফেক্ট ম্যাচ খুঁজুন",
                        en: "Find your perfect match among group members",
                        vi: "Tìm mảnh ghép hoàn hảo của bạn trong số các thành viên nhóm"
                },
                category: "love",
                guide: {
                        bn: '   {pn}: আপনার ম্যাচ খুঁজে পেতে ব্যবহার করুন',
                        en: '   {pn}: Use to find your match',
                        vi: '   {pn}: Sử dụng để tìm cặp đôi của bạn'
                }
        },

        langs: {
                bn: {
                        noGender: "× বেবি, আপনার জেন্ডার প্রোফাইলে সেট করা নেই",
                        noMatch: "× দুঃখিত, এই গ্রুপে আপনার জন্য কোনো ম্যাচ পাওয়া যায়নি",
                        success: "💞 𝐒𝐮𝐜𝐜𝐞𝐬𝐬𝐟𝐮𝐥 𝐏𝐚𝐢𝐫𝐢𝐧𝐠\n• %1\n• %2\n\n𝐋𝐨𝐯𝐞 𝐏𝐞𝐫𝐜𝐞𝐧𝐭𝐚𝐠𝐞: %3%",
                        error: "× সমস্যা হয়েছে: %1। প্রয়োজনে Contact Excited OVI।"
                },
                en: {
                        noGender: "× Baby, your gender is not defined in your profile",
                        noMatch: "× Sorry, no match found for you in this group",
                        success: "💞 𝐒𝐮𝐜𝐜𝐞𝐬𝐬𝐟𝐮𝐥 𝐏𝐚𝐢𝐫𝐢𝐧𝐠\n• %1\n• %2\n\n𝐋𝐨𝐯𝐞 𝐏𝐞𝐫𝐜𝐞𝐧𝐭𝐚𝐠𝐞: %3%",
                        error: "× API error: %1. Contact Excited OVI for help."
                },
                vi: {
                        noGender: "× Cưng ơi, giới tính của cưng không được xác định",
                        noMatch: "× Rất tiếc, không tìm thấy mảnh ghép nào cho cưng",
                        success: "💞 𝐆𝐡𝐞́𝐩 đ𝐨̂𝐢 𝐭𝐡𝐚̀𝐧𝐠 𝐜𝐨̂𝐧𝐠\n• %1\n• %2\n\n𝐓𝐲̉ 𝐥𝐞̣̂ 𝐭𝐢̀𝐧𝐡 𝐜𝐚̉𝐦: %3%",
                        error: "× Lỗi: %1. Liên hệ Excited OVI để hỗ trợ."
                }
        },

        onStart: async function ({ api, event, message, getLang, usersData }) {
                const authorName = String.fromCharCode(69, 120, 99, 105, 116, 101, 100, 32, 79, 86, 73);
                if (this.config.author !== authorName) {
                        return api.sendMessage("You are not authorized to change the author name.", event.threadID, event.messageID);
                }

                const outputPath = path.join(__dirname, "cache", `pair_${event.senderID}_${Date.now()}.png`);
                fs.ensureDirSync(path.dirname(outputPath));

                try {
                        api.setMessageReaction("😘", event.messageID, () => {}, true);

                        const threadData = await api.getThreadInfo(event.threadID);
                        const users = threadData.userInfo || [];
                        const myData = users.find((u) => String(u.id) === String(event.senderID)) || { id: event.senderID, name: await usersData.getName(event.senderID).catch(() => "User") };
                        const mentionID = Object.keys(event.mentions || {})[0] || (event.messageReply?.senderID || null);

                        let target, percentage;
                        if (mentionID) {
                                const owners = (global.GoatBot?.config?.adminBot || []).map(String);
                                if (owners.includes(String(mentionID)) && !owners.includes(String(event.senderID))) return message.reply("😤 আমার boss-এর সঙ্গে pair হবে না!");
                                target = users.find((u) => String(u.id) === String(mentionID)) || { id: mentionID, name: (event.mentions?.[mentionID] || await usersData.getName(mentionID).catch(() => "Partner")).replace(/^@/, "") };
                                percentage = 50 + ([String(event.senderID), String(mentionID)].sort().join(":").split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 51);
                        } else {
                                if (!myData.gender) return message.reply(getLang("noGender"));
                                const myGender = myData.gender.toUpperCase();
                                let matchCandidates;
                                if (myGender === "MALE") matchCandidates = users.filter((u) => u.gender === "FEMALE" && String(u.id) !== String(event.senderID));
                                else if (myGender === "FEMALE") matchCandidates = users.filter((u) => u.gender === "MALE" && String(u.id) !== String(event.senderID));
                                else matchCandidates = users.filter((u) => String(u.id) !== String(event.senderID));
                                if (matchCandidates.length === 0) {
                                        api.setMessageReaction("🥺", event.messageID, () => {}, true);
                                        return message.reply(getLang("noMatch"));
                                }
                                target = matchCandidates[Math.floor(Math.random() * matchCandidates.length)];
                                percentage = Math.floor(Math.random() * 100) + 1;
                        }

                        await makePairImage(api, usersData,
                                { id: event.senderID, name: myData.name || "User", thumbSrc: myData.thumbSrc },
                                { id: target.id, name: target.name || "Partner", thumbSrc: target.thumbSrc },
                                percentage, outputPath, 2);

                        return message.reply({
                                body: getLang("success", myData.name || "User", target.name || "Partner", percentage),
                                attachment: fs.createReadStream(outputPath)
                        }, () => {
                                api.setMessageReaction("✅", event.messageID, () => {}, true);
                                if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
                        });
                } catch (err) {
                        console.error("Pair Error:", err);
                        api.setMessageReaction("❌", event.messageID, () => {}, true);
                        if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
                        return message.reply(getLang("error", err.message));
                }
        }
};
