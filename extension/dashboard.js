// Local development can detect installation, but cannot pass credentials.
const production = "https://phonorix-ai.vercel.app";
if (window === window.top) {
  document.documentElement.dataset.phonorixExtension =
    chrome.runtime.getManifest().version;
  window.dispatchEvent(new Event("phonorix-installed"));
  if (location.origin === production) {
    window.addEventListener("message", (event) => {
      const port = event.ports[0];
      if (
        event.origin !== production ||
        event.source !== window ||
        !/^\/dashboard\/?$/.test(location.pathname) ||
        event.data !== "phonorix-pair" ||
        !port
      )
        return;
      port.onmessage = async ({ data }) => {
        port.onmessage = null;
        try {
          if (typeof data !== "string" || !/^[a-f0-9]{64}$/.test(data)) {
            port.postMessage({
              error: "Invalid pairing code. Try connecting again.",
            });
            return;
          }
          const result = await chrome.runtime.sendMessage({
            action: "connect",
            code: data,
          });
          port.postMessage(
            result?.connected
              ? {
                  connected: true,
                  ...(result.partial && { notice: result.note }),
                }
              : {
                  error:
                    result?.error || "Chrome did not confirm the connection.",
                },
          );
        } catch {
          port.postMessage({
            error:
              "Extension worker unavailable. Reload the extension and refresh this page.",
          });
        } finally {
          port.close();
        }
      };
      port.postMessage("ready");
    });
  }
}
