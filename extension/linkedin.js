// Isolated-world functions must be self-contained. Keep the profile image identifier local.
export function identity() {
  const image = document.querySelector(
    "header img.global-nav__me-photo, .global-nav__me img, button.global-nav__primary-link-me-menu-trigger img",
  );
  return (
    image?.src.match(
      /\/(?:media|image(?:\/v2)?)\/([^/]+)\/profile-displayphoto/i,
    )?.[1] || null
  );
}

export async function comment(job, account, phase) {
  const wait = () => new Promise((resolve) => setTimeout(resolve, 400));
  const blocked = () =>
    /checkpoint|challenge|captcha|authwall|login/i.test(location.pathname) ||
    document.querySelector(
      'iframe[src*="captcha" i],[id*="captcha" i],.artdeco-inline-feedback--warning,[role="alertdialog"]',
    ) ||
    document
      .querySelector('[role="alert"]')
      ?.innerText.match(
        /warning|restriction|limited|suspend|blocked|verify|challenge/i,
      ) ||
    /temporarily restricted|security check|unusual activity|automated activity|verify your identity|captcha|you.re restricted|reached.*limit|community guidelines violation/i.test(
      document.body.innerText,
    );
  const samePhoto = (img) =>
    img?.src.includes("/" + account + "/profile-displayphoto");
  const find = () => {
    const posts = [
      ...document.querySelectorAll("main [data-urn],main [data-id]"),
    ].filter((el) =>
      [el.dataset.urn, el.dataset.id].includes(job.url.split("/").at(-2)),
    );
    return posts.length === 1 ? posts[0] : null;
  };
  const safe = () => {
    if (blocked()) return "LinkedIn warning";
    if (location.origin + location.pathname !== job.url)
      return "Check LinkedIn";
    if (
      !samePhoto(
        document.querySelector(
          "header img.global-nav__me-photo, .global-nav__me img, button.global-nav__primary-link-me-menu-trigger img",
        ),
      )
    )
      return "Account mismatch";
  };
  for (let i = 0; i < 20 && !find(); i++) {
    if (blocked()) return "LinkedIn warning";
    await wait();
  }
  const problem = safe();
  if (problem) return problem;
  const post = find();
  if (!post) return "Check LinkedIn";
  const ownComment = () =>
    [
      ...post.querySelectorAll(
        "article.comments-comment-item, article.comments-comment-entity",
      ),
    ].find(
      (el) =>
        samePhoto(el.querySelector("img")) &&
        [
          ...el.querySelectorAll(
            ".comments-comment-item__main-content,.comments-comment-item__commentary,.comments-comment-entity__content,.update-components-text",
          ),
        ].some((t) => t.innerText.trim() === job.text),
    );
  if (ownComment()) return "Check LinkedIn";
  const box = () =>
    post.querySelector(".comments-comment-box, .comments-comment-box--cr");
  if (!box() && phase === "prepare") {
    const open = post.querySelector(
      "button.comment-button,button.social-actions-button[aria-label='Comment']",
    );
    if (!open) return "Editor unavailable";
    open.click();
    for (let i = 0; i < 10 && !box(); i++) {
      if (blocked()) return "LinkedIn warning";
      await wait();
    }
  }
  const form = box();
  const editor = form?.querySelector(
    '[contenteditable="true"][role="textbox"],.ql-editor[contenteditable="true"]',
  );
  if (
    !editor ||
    !editor.getClientRects().length ||
    form.closest(".comments-comment-item,.comments-comment-entity")
  )
    return "Editor unavailable";
  if (!samePhoto(form.querySelector("img"))) return "Account mismatch";
  if (phase === "prepare") {
    if (editor.innerText.trim() || safe()) return "Check LinkedIn";
    editor.focus();
    if (!document.execCommand("insertText", false, job.text))
      return "Editor unavailable";
    return editor.innerText.trim() === job.text
      ? "ready"
      : "Editor unavailable";
  }
  const submit = form.querySelector(
    "button.comments-comment-box__submit-button,button.comments-comment-box__submit-button--cr",
  );
  if (
    phase !== "submit" ||
    !submit ||
    submit.disabled ||
    submit.getAttribute("aria-disabled") === "true" ||
    editor.innerText.trim() !== job.text
  )
    return "Editor unavailable";
  if (safe() || find() !== post) return "Check LinkedIn";
  submit.click();
  for (let i = 0; i < 25; i++) {
    await wait();
    const problem = safe();
    if (problem) return problem;
    const own = ownComment();
    if (
      own?.isConnected &&
      !own.querySelector('[aria-busy="true"]') &&
      !editor.innerText.trim()
    ) {
      const link = own.querySelector('a[href*="commentUrn="]')?.href;
      const urn = own.dataset.id || own.dataset.urn;
      if (
        link?.startsWith("https://www.linkedin.com/feed/update/") ||
        /^urn:li:comment:/.test(urn || "")
      )
        return {
          posted: true,
          ...(link?.startsWith("https://www.linkedin.com/feed/update/") && {
            url: link,
          }),
        };
    }
  }
  return "Delivery unconfirmed";
}
