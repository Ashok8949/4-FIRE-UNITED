/* eslint-disable max-len, require-jsdoc */
const {setGlobalOptions} = require("firebase-functions");
const {onDocumentCreated} = require("firebase-functions/v2/firestore");
const admin = require("firebase-admin");
const {defineSecret} = require("firebase-functions/params");
const crypto = require("crypto");
const {buildChallengeRegistrationMessage} = require("./telegram-format");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {isAllowedTelegramAdmin, buildTelegramAdminRequest} = require("./telegram-admin-gateway");
const {validateAdminPushInput} = require("./notification-delivery");
const {normalizeNotificationPreference, normalizeNotificationIds, filterPlayerNotifications} = require("./player-notification-center");

const TELEGRAM_ADMIN_EMAILS = defineSecret("TELEGRAM_ADMIN_EMAILS");
const FOUR_FU_ADMIN_EMAILS = defineSecret("FOUR_FU_ADMIN_EMAILS");
const WORKER_ADMIN_API_URL = defineSecret("WORKER_ADMIN_API_URL");
const WORKER_ADMIN_API_TOKEN = defineSecret("WORKER_ADMIN_API_TOKEN");

const TELEGRAM_BOT_TOKEN = defineSecret("TELEGRAM_BOT_TOKEN");
const TELEGRAM_CHAT_IDS = defineSecret("TELEGRAM_CHAT_IDS");
const TELEGRAM_REGISTRATION_ALERTS_ENABLED = defineSecret("TELEGRAM_REGISTRATION_ALERTS_ENABLED");


admin.initializeApp();

setGlobalOptions({
  maxInstances: 10,
  region: "asia-south1",
});


// ============================================
// SEND PUSH NOTIFICATION
// ============================================

exports.sendPushNotification = onDocumentCreated(
    {
      document: "notifications/{notificationId}",
      retry: true,
    },
    async (event) => {
      const snapshot = event.data;
      if (!snapshot) return;
      const notification = snapshot.data() || {};
      if (notification.type !== "push") return;

      const db = admin.firestore();
      const notificationId = String(event.params.notificationId || "");
      if (!notificationId) return;
      const logRef = db.collection("notificationDeliveryLogs").doc(notificationId);
      const claimed = await db.runTransaction(async (transaction) => {
        const current = await transaction.get(logRef);
        const data = current.exists ? current.data() : {};
        if (data.status === "sent") return false;
        const leaseUntil = data.processingUntil && data.processingUntil.toDate
            ? data.processingUntil.toDate().getTime() : 0;
        if (data.status === "processing" && leaseUntil > Date.now()) return false;
        transaction.set(logRef, {
          channel: "firebase_fcm",
          status: "processing",
          attempts: Number(data.attempts || 0) + 1,
          processingUntil: admin.firestore.Timestamp.fromMillis(Date.now() + 300000),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, {merge: true});
        return true;
      });
      if (!claimed) return;

      const saveDelivery = async (summary, extra = {}) => {
        const record = {
          ...summary,
          ...extra,
          processingUntil: admin.firestore.FieldValue.delete(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };
        await logRef.set(record, {merge: true});
        await snapshot.ref.set({
          delivery: {
            ...summary,
            ...extra,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
        }, {merge: true});
      };

      try {
        const title = String(notification.title || "4 FIRE UNITED").slice(0, 100);
        const message = String(notification.message || "").slice(0, 500);
        const link = String(notification.link || "/player-dashboard.html");
        const target = String(notification.target || "ALL");

        let tokenQuery = db.collection("fcmTokens");
        if (target !== "ALL") {
          const playerDoc = await db.collection("players").doc(target).get();
          if (!playerDoc.exists) {
            await saveDelivery({
              provider: "firebase_fcm", status: "skipped",
              attemptedCount: 0, successCount: 0, failureCount: 0,
              errorCodes: {},
            }, {reason: "target_player_not_found"});
            return;
          }
          const playerEmail = playerDoc.data()?.loginEmail;
          if (!playerEmail) {
            await saveDelivery({
              provider: "firebase_fcm", status: "skipped",
              attemptedCount: 0, successCount: 0, failureCount: 0,
              errorCodes: {},
            }, {reason: "target_player_has_no_login_email"});
            return;
          }
          tokenQuery = tokenQuery.where("playerEmail", "==", playerEmail);
        }

        const tokenSnapshot = await tokenQuery.get();
        const tokenDocs = tokenSnapshot.docs.filter((doc) => doc.data()?.token);
        const playerIds = [...new Set(tokenDocs.map((doc) => String(doc.data()?.playerId || "")).filter(Boolean))];
        const preferenceSnapshots = await Promise.all(playerIds.map((playerId) => db.collection("players").doc(playerId).collection("notificationSettings").doc("preferences").get()));
        const disabledPlayerIds = new Set();
        preferenceSnapshots.forEach((snapshot, index) => { if (snapshot.exists && snapshot.data()?.pushEnabled === false) disabledPlayerIds.add(playerIds[index]); });
        const eligibleTokenDocs = tokenDocs.filter((doc) => !disabledPlayerIds.has(String(doc.data()?.playerId || "")));
        const tokens = eligibleTokenDocs.map((doc) => String(doc.data().token));
        if (tokens.length === 0) {
          await saveDelivery({
            provider: "firebase_fcm", status: "skipped",
            attemptedCount: 0, successCount: 0, failureCount: 0,
            errorCodes: {},
          }, {reason: "no_registered_devices"});
          return;
        }

        const {chunkTokens, summarizeFcmResponses} = require("./notification-delivery");
        const allResponses = [];
        const invalidTokens = new Set();
        const batches = chunkTokens(tokens);
        for (const tokenBatch of batches) {
          const multicastMessage = {
            notification: {title, body: message},
            data: {title, body: message, url: link},
            webpush: {
              notification: {
                title, body: message,
                icon: "/images/logo/logo.png",
                badge: "/images/logo/logo.png",
                tag: "4fu-notification-" + notificationId,
                renotify: false,
              },
              fcmOptions: {link},
            },
            tokens: tokenBatch,
          };
          const response = await admin.messaging().sendEachForMulticast(multicastMessage);
          response.responses.forEach((result, index) => {
            allResponses.push(result);
            const code = result.error && result.error.code;
            if (code === "messaging/registration-token-not-registered" ||
                code === "messaging/invalid-registration-token") {
              invalidTokens.add(tokenBatch[index]);
            }
          });
        }

        const summary = summarizeFcmResponses(allResponses);
        if (invalidTokens.size > 0) {
          const invalidDocs = tokenDocs.filter((doc) => invalidTokens.has(String(doc.data().token)));
          for (let offset = 0; offset < invalidDocs.length; offset += 400) {
            const batch = db.batch();
            invalidDocs.slice(offset, offset + 400).forEach((doc) => batch.delete(doc.ref));
            await batch.commit();
          }
        }
        await saveDelivery(summary, {
          target,
          optedOutPlayerCount: disabledPlayerIds.size,
          invalidTokenCount: invalidTokens.size,
          completedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        console.log("4FU FCM delivery:", {
          notificationId,
          status: summary.status,
          attempted: summary.attemptedCount,
          sent: summary.successCount,
          failed: summary.failureCount,
        });
      } catch (error) {
        const code = String(error && error.code || "messaging/unknown-error").slice(0, 100);
        await saveDelivery({
          provider: "firebase_fcm", status: "failed",
          attemptedCount: 0, successCount: 0, failureCount: 0,
          errorCodes: {[code]: 1},
        }, {reason: "provider_request_failed"});
        throw error;
      }
    },
);


/**
 * Sends a minimal admin-only Telegram alert when a 4FU challenge registration
 * is created. Delivery is opt-in and idempotent per registration/destination.
 */
exports.notifyChallengeRegistrationTelegram = onDocumentCreated(
    {
      document: "challengeRegistrations/{registrationId}",
      secrets: [
        TELEGRAM_BOT_TOKEN,
        TELEGRAM_CHAT_IDS,
        TELEGRAM_REGISTRATION_ALERTS_ENABLED,
      ],
      retry: true,
    },
    async (event) => {
      if (TELEGRAM_REGISTRATION_ALERTS_ENABLED.value() !== "true") return;
      const token = TELEGRAM_BOT_TOKEN.value();
      const chatIds = TELEGRAM_CHAT_IDS.value()
          .split(",").map((value) => value.trim()).filter(Boolean);
      if (!token || chatIds.length === 0) {
        console.warn("Challenge Telegram alert skipped: secrets are not configured.");
        return;
      }

      const snapshot = event.data;
      if (!snapshot) return;
      const registration = snapshot.data() || {};
      const registrationId = String(event.params.registrationId || "");
      if (!registrationId) return;
      const message = buildChallengeRegistrationMessage(registration, registrationId);
      const db = admin.firestore();
      const rootRef = db.collection("telegramNotificationDeliveries")
          .doc("challenge_" + registrationId);

      for (const chatId of chatIds) {
        const destinationHash = crypto.createHash("sha256")
            .update(chatId).digest("hex").slice(0, 32);
        const deliveryRef = rootRef.collection("destinations").doc(destinationHash);
        const claimed = await db.runTransaction(async (transaction) => {
          const current = await transaction.get(deliveryRef);
          const data = current.exists ? current.data() : {};
          if (data.status === "sent") return false;
          const leaseUntil = data.processingUntil && data.processingUntil.toDate
              ? data.processingUntil.toDate().getTime() : 0;
          if (data.status === "processing" && leaseUntil > Date.now()) return false;
          transaction.set(deliveryRef, {
            status: "processing",
            attempts: Number(data.attempts || 0) + 1,
            processingUntil: admin.firestore.Timestamp.fromMillis(Date.now() + 120000),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }, {merge: true});
          return true;
        });
        if (!claimed) continue;

        try {
          const response = await fetch(
              "https://api.telegram.org/bot" + token + "/sendMessage",
              {
                method: "POST",
                headers: {"content-type": "application/json"},
                body: JSON.stringify({
                  chat_id: chatId,
                  text: message,
                  disable_web_page_preview: true,
                }),
              },
          );
          const payload = await response.json().catch(() => ({}));
          if (!response.ok || payload.ok !== true) {
            throw new Error("Telegram API delivery rejected (HTTP " + response.status + ").");
          }
          await deliveryRef.set({
            status: "sent",
            telegramMessageId: String(payload.result && payload.result.message_id || ""),
            processingUntil: admin.firestore.FieldValue.delete(),
            lastError: admin.firestore.FieldValue.delete(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }, {merge: true});
        } catch (error) {
          await deliveryRef.set({
            status: "failed",
            processingUntil: admin.firestore.FieldValue.delete(),
            lastError: String(error && error.message || "Telegram delivery failed").slice(0, 180),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }, {merge: true});
          throw error;
        }
      }
    },
);

// ============================================
// 4FU PRO PAYMENT SYSTEM
// ============================================

exports.proPayments =
    require("./proPayments").proPayments;

exports.expireProEntitlements =
    require("./proPayments").expireProEntitlements;



async function resolveAuthenticatedPlayer(request) {
  const user = request.auth;
  const email = String(user?.token?.email || "").trim().toLowerCase();
  if (!user?.uid || !email || user.token.email_verified !== true) throw new HttpsError("unauthenticated", "A verified player account is required.");
  const snapshot = await admin.firestore().collection("players").where("loginEmail", "==", email).limit(2).get();
  if (snapshot.size !== 1) throw new HttpsError("permission-denied", "A unique player profile could not be verified.");
  const playerDoc = snapshot.docs[0];
  const player = playerDoc.data() || {};
  if (player.authUid && player.authUid !== user.uid) throw new HttpsError("permission-denied", "This player profile is linked to another account.");
  return {playerId: playerDoc.id, playerRef: playerDoc.ref};
}

exports.getPlayerNotificationCenter = onCall(async (request) => {
  const {playerId, playerRef} = await resolveAuthenticatedPlayer(request);
  const db = admin.firestore();
  const results = await Promise.all([
    db.collection("notifications").orderBy("createdAt", "desc").limit(100).get(),
    playerRef.collection("notificationStates").get(),
    playerRef.collection("notificationSettings").doc("preferences").get(),
  ]);
  const readState = {};
  results[1].forEach((doc) => { readState[doc.id] = doc.data() || {}; });
  const rows = results[0].docs.map((doc) => ({id: doc.id, data: doc.data() || {}, createdAt: doc.data()?.createdAt?.toMillis?.() || 0}));
  const notifications = filterPlayerNotifications(rows, playerId, readState);
  return {notifications, preferences: normalizeNotificationPreference(results[2].exists ? results[2].data() : {}), unreadCount: notifications.filter((item) => !item.isRead).length};
});

exports.setPlayerNotificationReadState = onCall(async (request) => {
  const {playerRef} = await resolveAuthenticatedPlayer(request);
  let ids;
  try { ids = normalizeNotificationIds(request.data?.notificationIds); } catch (error) { throw new HttpsError("invalid-argument", "Select between 1 and 50 valid notifications."); }
  if (typeof request.data?.isRead !== "boolean") throw new HttpsError("invalid-argument", "Read state must be true or false.");
  const batch = admin.firestore().batch();
  ids.forEach((id) => batch.set(playerRef.collection("notificationStates").doc(id), {isRead: request.data.isRead, updatedAt: admin.firestore.FieldValue.serverTimestamp()}, {merge: true}));
  await batch.commit();
  return {ok: true, updated: ids.length, isRead: request.data.isRead};
});

exports.setPlayerNotificationPreferences = onCall(async (request) => {
  const {playerRef} = await resolveAuthenticatedPlayer(request);
  if (typeof request.data?.pushEnabled !== "boolean") throw new HttpsError("invalid-argument", "Push preference must be true or false.");
  const preferences = normalizeNotificationPreference(request.data);
  await playerRef.collection("notificationSettings").doc("preferences").set({...preferences, updatedAt: admin.firestore.FieldValue.serverTimestamp()}, {merge: true});
  return {ok: true, preferences};
});
/**
 * Creates an admin-authorized push notification record. The existing
 * onDocumentCreated trigger handles FCM delivery and writes channel results.
 */
exports.createAdminPushNotification = onCall(
    {secrets: [FOUR_FU_ADMIN_EMAILS]},
    async (request) => {
      if (!isAllowedTelegramAdmin(request.auth, FOUR_FU_ADMIN_EMAILS.value())) {
        throw new HttpsError("permission-denied", "Administrator access is required.");
      }
      let input;
      try {
        input = validateAdminPushInput(request.data);
      } catch (error) {
        throw new HttpsError("invalid-argument", "A valid title, message and same-site link are required.");
      }
      const notificationRef = await admin.firestore().collection("notifications").add({
        ...input,
        isRead: false,
        type: "push",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        createdBy: String(request.auth.token.email || "Administrator").slice(0, 160),
        delivery: {
          provider: "firebase_fcm",
          status: "queued",
          attemptedCount: 0,
          successCount: 0,
          failureCount: 0,
        },
      });
      return {ok: true, notificationId: notificationRef.id, status: "queued"};
    },
);

/**
 * Secure Firebase-authenticated proxy for Telegram Worker admin endpoints.
 * Only verified emails in TELEGRAM_ADMIN_EMAILS can invoke it. Worker credentials
 * remain server-side Firebase secrets and are never returned to the browser.
 */
exports.telegramAdminGateway = onCall(
    {secrets: [TELEGRAM_ADMIN_EMAILS, WORKER_ADMIN_API_URL, WORKER_ADMIN_API_TOKEN]},
    async (request) => {
      if (!isAllowedTelegramAdmin(request.auth, TELEGRAM_ADMIN_EMAILS.value())) {
        throw new HttpsError("permission-denied", "Administrator access is required.");
      }
      let operation;
      try {
        operation = buildTelegramAdminRequest(request.data);
      } catch (error) {
        const code = error.message === "dispatch-confirmation-required" ? "failed-precondition" : "invalid-argument";
        throw new HttpsError(code, "Invalid Telegram administration request.");
      }
      let baseUrl = WORKER_ADMIN_API_URL.value().trim();
      while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
      const token = WORKER_ADMIN_API_TOKEN.value().trim();
      let parsedBaseUrl;
      try {
        parsedBaseUrl = new URL(baseUrl);
      } catch (_) {
        parsedBaseUrl = null;
      }
      if (!parsedBaseUrl || parsedBaseUrl.protocol !== "https:" || !token) {
        throw new HttpsError("failed-precondition", "Telegram admin gateway is not configured.");
      }
      let response;
      try {
        response = await fetch(baseUrl + operation.path, {
          method: operation.method,
          headers: {Authorization: "Bearer " + token, "content-type": "application/json"},
          ...(operation.method === "POST" ? {body: "{}"} : {}),
          signal: AbortSignal.timeout(12000),
        });
      } catch (error) {
        console.error("Telegram admin gateway upstream request failed:", String(error?.message || error).slice(0, 160));
        throw new HttpsError("unavailable", "Telegram service is temporarily unavailable.");
      }
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok === false) {
        const status = response.status === 404 ? "not-found" : response.status === 409 ? "failed-precondition" : response.status === 401 || response.status === 403 ? "permission-denied" : "unavailable";
        throw new HttpsError(status, String(payload.error || "Telegram operation failed.").slice(0, 180));
      }
      return payload;
    },
);
