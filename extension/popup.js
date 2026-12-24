const form = document.querySelector("form"),
  toggle = document.querySelector("#toggle"),
  state = document.querySelector("#state");
let confirmHandle;
async function send(action, code) {
  toggle.disabled = form.querySelector("button").disabled = true;
  if (action === "connect")
    state.textContent = "Checking LinkedIn and connecting…";
  try {
    const result = await chrome.runtime.sendMessage({
      action,
      code,
      confirmHandle,
    });
    confirmHandle = result.confirmHandle;
    if (confirmHandle) {
      state.textContent =
        "Confirm @" +
        confirmHandle +
        " as your account for approved comments. Click Resume again to continue.";
      return;
    }
    if (result.error) {
      if (action === "status") form.hidden = false;
      state.textContent = result.error;
      return;
    }
    form.hidden = result.connected;
    toggle.hidden = !result.connected;
    toggle.textContent = result.paused ? "Resume" : "Pause";
    state.textContent = result.connected
      ? (result.paused ? "Paused" : "Connected") +
        " · " +
        result.count +
        " posted in 24h · " +
        result.attempts +
        "/10 attempts. " +
        result.warmup +
        ". " +
        (result.note || "")
      : "Disconnected. Generate a code in Phonorix Settings.";
    form.reset();
  } catch {
    state.textContent = "Connection unavailable. Reopen the popup.";
  } finally {
    toggle.disabled = form.querySelector("button").disabled = false;
  }
}
form.onsubmit = (e) => {
  e.preventDefault();
  send("connect", form.querySelector("input").value.trim());
};
toggle.onclick = () =>
  send(toggle.textContent === "Pause" ? "pause" : "resume");
send("status");
