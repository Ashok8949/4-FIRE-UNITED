/* eslint-disable max-len, no-control-regex, require-jsdoc */
function clean(value, maxLength) {
  return String(value || "").replace(/[\\u0000-\\u001f\\u007f]/g, " ")
      .replace(/\\s+/g, " ").trim().slice(0, maxLength);
}

function buildChallengeRegistrationMessage(data, registrationId) {
  const leader = clean(data.leaderName, 80) || "New player";
  const challenge = clean(data.challengeType, 20) || "Challenge";
  const team = clean(data.teamName, 80);
  const uid = clean(data.leaderUID, 32);
  const id = clean(data.registrationId || registrationId, 40);
  return [
    "🔥 4FU NEW CHALLENGE REGISTRATION",
    "Player: " + leader,
    "Challenge: " + challenge,
    team ? "Team: " + team : "",
    uid ? "Player UID: " + uid : "",
    "Registration ID: " + id,
    "Review it in the 4FU admin panel.",
  ].filter(Boolean).join("\\n").slice(0, 1200);
}

module.exports = {clean, buildChallengeRegistrationMessage};
