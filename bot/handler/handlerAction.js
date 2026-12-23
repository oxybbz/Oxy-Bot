const createFuncMessage = global.utils.message;
const handlerCheckDB = require("./handlerCheckData.js");

module.exports = (
  api,
  threadModel,
  userModel,
  dashBoardModel,
  globalModel,
  usersData,
  threadsData,
  dashBoardData,
  globalData
) => {
  const handlerEvents = require(
    process.env.NODE_ENV == "development"
      ? "./handlerEvents.dev.js"
      : "./handlerEvents.js"
  )(
    api,
    threadModel,
    userModel,
    dashBoardModel,
    globalModel,
    usersData,
    threadsData,
    dashBoardData,
    globalData
  );

  return async function (event) {
    // 🚫 Never react to the bot's own messages/events. Without this, a
    // reply containing a trigger word (e.g. "Bot"/"Ovi"/"মালিক") is
    // delivered back to the bot and it replies to itself — the double
    // reply seen in TEST DRIVE. No exceptions, not even -start.
    const _selfIDs = new Set(["61597787847467"]);
    if (global.GoatBot?.botID) _selfIDs.add(String(global.GoatBot.botID));
    if (global.botID) _selfIDs.add(String(global.botID));
    try {
      const _currentID =
        typeof api.getCurrentUserID === "function" && api.getCurrentUserID();
      if (_currentID) _selfIDs.add(String(_currentID));
    } catch (_) {}
    const _actorID = event.senderID || event.userID || event.author;
    if (_actorID && _selfIDs.has(String(_actorID))) return;

    // ✅ Anti-Inbox Protection (E2EE messages are never normal inbox spam)
    if (
      !event.isE2EE &&
      global.GoatBot.config.antiInbox == true &&
      (event.senderID == event.threadID ||
        event.userID == event.senderID ||
        event.isGroup == false) &&
      (event.senderID || event.userID || event.isGroup == false)
    )
      return;

    // Reply = mention: replying to someone's message with a command
    // (e.g. reply + "-pair") targets that person, same as mentioning
    // them. Applies to every command that reads event.mentions.
    try {
      const _replyID = event.messageReply?.senderID;
      const _isCmd = /^-/.test((event.body || "").trim());
      if (_isCmd && _replyID && String(_replyID) !== String(event.senderID)
        && !_selfIDs.has(String(_replyID))
        && !Object.keys(event.mentions || {}).length) {
        let _rname = event.messageReply?.senderName || "";
        if (!_rname && usersData?.getName) _rname = await usersData.getName(_replyID).catch(() => "");
        event.mentions = { [String(_replyID)]: _rname || "User" };
      }
    } catch (_) {}

    const message = createFuncMessage(api, event);
    await handlerCheckDB(usersData, threadsData, event);

    const handlerChat = await handlerEvents(event, message);
    if (!handlerChat) return;

    const {
      onAnyEvent,
      onFirstChat,
      onStart,
      onChat,
      onReply,
      onEvent,
      handlerEvent,
      onReaction,
      typ,
      presence,
      read_receipt
    } = handlerChat;

    // 🔁 Dedupe onChat: if the same message is delivered twice (MQTT
    // redelivery / reconnect replay), onChat handlers (baby/bot trigger,
    // owner reply, autoreact...) must run only once for that messageID.
    const runOnChatOnce = () => {
      if (!event.messageID) return onChat();
      const seen = (global.__juiceOnChatSeen ??= new Map());
      const now = Date.now();
      const key = `${event.threadID || ""}:${event.messageID}`;
      const last = seen.get(key);
      if (last && now - last < 10 * 60 * 1000) return;
      seen.set(key, now);
      // Keep the cache bounded: drop expired entries, cap total size.
      if (seen.size > 1000) {
        for (const [k, t] of seen) {
          if (now - t >= 10 * 60 * 1000 || seen.size > 1000) seen.delete(k);
          if (seen.size <= 1000) break;
        }
      }
      return onChat();
    };

    // Sync the stopped flag from the shared database (cached 2s) so that
    // during a deploy, when old and new instances briefly run together,
    // -stop silences both instead of only the one that received it.
    try {
      const _nowSync = Date.now();
      if (globalData && (!global.__botStoppedSyncAt || _nowSync - global.__botStoppedSyncAt > 2000)) {
        global.__botStoppedSyncAt = _nowSync;
        const _bid0 = String((typeof api.getCurrentUserID === "function" && api.getCurrentUserID()) || global.GoatBot?.botID || ""); const _shared = await globalData.get("botStopped_" + _bid0, "data", false);
        if (typeof _shared === "boolean") global.botStopped = _shared;
        const _bid = String((typeof api.getCurrentUserID === "function" && api.getCurrentUserID()) || global.GoatBot?.botID || ""); global.__oxyAccess = await globalData.get("oxyAccess_" + _bid, "data", {}) || {};
        global.__stoppedThreads = await globalData.get("botStoppedThreads_" + _bid, "data", {}) || {};
      }
    } catch (_) {}

    const _body = (event.body || "").trim().toLowerCase();
    const _threadStopped = !!(global.__stoppedThreads || {})[String(event.threadID)];
    const _hasOxyAccs = ((global.__oxyAccess || {})[String(event.threadID)] || [])
      .map(String).includes(String(event.senderID));
    const _isOwnerStart =
      ((String(event.senderID) === "61596098282639" || (process.env.BOT_EXTRA_OWNER && String(event.senderID) === String(process.env.BOT_EXTRA_OWNER))) || _hasOxyAccs) &&
      (/^-start2?\b/.test(_body) || _body === "start" || _body === "start2");
    const _stoppedHere = global.botStopped || _threadStopped;
    // Stopped means stopped: no onAnyEvent/onFirstChat/onChat (baby/bot
    // trigger, autoreact, adminmention, autolink, owner reply...), command
    // or reply answers at all — only the owner's start/-start gets through.

    // Owner protection: fun/effect commands cannot target Excited OVI.
    const _cmdName = (_body.match(/^-([a-z0-9_]+)/) || [])[1] || "";
    const _effectCmds = new Set(["hijla","chagol","murgi","gu","tuntun","toilet","tv","jail","kill","kidnap","wanted","rip","trash","hitler","xray","slap","butslap","dog","bondhu","amarbondhu","relation","marry","kiss","kiss2","hug","propose","roast","kicked","suspend","hack","blur","nokia","pet","myex","fakechat","fakechat2","post","videocall"]);
    const _mentionsOwner = Object.keys(event.mentions || {}).map(String).includes("61596098282639")
      || String(event.messageReply?.senderID || "") === "61596098282639";
    if (_effectCmds.has(_cmdName) && _mentionsOwner && String(event.senderID) !== "61596098282639") {
      try { await api.sendMessage("⛔ মালিক Excited OVI-কে mention দিয়ে এটা করা যাবে না।", event.threadID, event.messageID); } catch (_) {}
      return;
    }

    if (!_stoppedHere || _isOwnerStart) onAnyEvent();

    switch (event.type) {
      case "message":
      case "message_reply":
      case "message_unsend": {
        if (!_stoppedHere) { onFirstChat(); runOnChatOnce(); onStart(); onReply(); }
        else if (_isOwnerStart && (_body === "start" || _body === "start2")) { runOnChatOnce(); } // bare start: start.js onChat restarts
        else if (_isOwnerStart && /^-start2?\b/.test(_body)) { onStart(); }
        break;
      }

      case "event":
        if (!_stoppedHere) {
          handlerEvent();
          onEvent();
        } else {
          // Bot off thakleo welcome card ar antileave add-back jabe.
          handlerEvent(["welcome", "antileave"]);
        }
        break;

      case "message_reaction":
        if (_stoppedHere) break;
        onReaction();

        // 💣 React-Unsend System
        try {
          const cfg = global.GoatBot.config.reactUnsend || {};
          const adminIDs = global.GoatBot.config.adminBot || [];
          const isAdmin = adminIDs.includes(event.userID || event.senderID);

          if (
            cfg.enable &&
            cfg.emojis?.includes(event.reaction) &&
            (!cfg.onlyAdmin || isAdmin)
          ) {
            await api.unsendMessage(event.messageID);
          }
        } catch (err) {
          console.error("❌ React-Unsend Error:", err);
        }

        break;

      case "typ":
        typ();
        break;

      case "presence":
        presence();
        break;

      case "read_receipt":
        read_receipt();
        break;

      default:
        break;
    }
  };
};
