// Chrome serializes the injected function without its imports. Identity stays in Chrome.
export async function linkedIn(job, account, phase) {
  const wait = () => new Promise((resolve) => setTimeout(resolve, 400));
  const blocked = () =>
    /checkpoint|challenge|captcha/i.test(location.pathname) ||
    document.querySelector(
      'iframe[src*="captcha" i],[id*="captcha" i],.artdeco-inline-feedback--warning,[role="alertdialog"]',
    ) ||
    document
      .querySelector('[role="alert"]')
      ?.innerText.match(
        /warning|restriction|limited|suspend|blocked|verify|challenge/i,
      ) ||
    /temporarily restricted|security check|unusual activity|automated activity|verify your identity|captcha|you.re restricted|reached.*limit|community guidelines violation/i.test(
      job
        ? document.body.innerText
        : document.querySelector("main h1,[role=dialog]")?.innerText || "",
    );
  const loggedOut = () =>
    /^\/(?:authwall|login|signup|uas)(?:\/|$)/i.test(location.pathname) ||
    document.querySelector(
      'form[action*="login"] input[type="password"],input[name="session_password"]',
    );
  const handle = (value) => {
    if (!value) return;
    const url = URL.parse(value, "https://www.linkedin.com");
    if (!url || url.origin !== "https://www.linkedin.com") return;
    const slug = url.pathname.match(/^\/in\/([^/]+)\/?$/i)?.[1];
    if (!slug) return;
    try {
      const id = decodeURIComponent(slug).toLowerCase();
      if (id !== "me" && /^[\p{L}\p{N}_.-]+$/u.test(id)) return id;
    } catch {
      /* Ignore malformed profile links. */
    }
  };
  const photo = (img) =>
    img?.src?.match(
      /\/(?:media|image(?:\/v2)?)\/([^/]+)\/profile-displayphoto/i,
    )?.[1];
  const nav = () => {
    const links = document.querySelectorAll(
      '.global-nav__me a[href*="/in/"],header nav a[href*="/in/"],nav a[aria-label*="profile" i][href*="/in/"],nav a[data-test-id="profile-link"],header a[aria-label*="profile" i][href*="/in/"],.profile-card-profile-link,.feed-identity-module a[href*="/in/"],.profile-card a[href*="/in/"]',
    );
    return {
      handle: [...links].map((link) => handle(link.href)).find(Boolean),
      member: document
        .querySelector(
          'meta[name="memberId"],meta[name="member-id"],meta[name="li:member_id"]',
        )
        ?.content?.match(/^[1-9]\d*$/)?.[0],
      photo: photo(
        document.querySelector(
          "header img.global-nav__me-photo, .global-nav__me img, button.global-nav__primary-link-me-menu-trigger img",
        ),
      ),
    };
  };
  if (!job) {
    if (loggedOut()) return { error: "LI_SIGN_IN" };
    if (blocked()) return { error: "LI_CHECKPOINT" };
    const self = nav();
    // Only the worker’s self-profile navigation may use the page's canonical identity.
    if (phase === "self" && location.pathname.startsWith("/in/")) {
      const id =
        handle(location.href) ||
        handle(document.querySelector('link[rel="canonical"]')?.href) ||
        handle(document.querySelector('meta[property="og:url"]')?.content);
      if (id && self.handle && self.handle !== id)
        return { error: "LI_CONFLICT" };
      if (id) self.handle = id;
    }
    if (self.handle || self.member || self.photo) return self;
    const profile = document.querySelector(
      ".profile-card,.feed-identity-module,.global-nav__me,header [data-test-id='me-menu']",
    );
    const detail = profile
      ?.querySelector?.(
        "h2,h3,.profile-card-name,.profile-card-headline,.t-bold,.t-black--light,[aria-label]",
      )
      ?.textContent?.trim();
    const signedIn = document.querySelector(
      'nav a[href*="/mynetwork/"],header a[href*="/messaging/"],.global-nav__me,button[aria-label="Me"]',
    );
    return signedIn || detail ? { partial: true } : null;
  }
  // Retain compatibility with existing installations that stored just a photo ID.
  if (typeof account === "string") account = { photo: account };
  const matches = (current) => {
    for (const key of ["member", "handle", "photo"]) {
      if (account?.[key] && current[key]) return account[key] === current[key];
    }
    return false;
  };
  const actor = (root) => ({
    handle: handle(root?.querySelector?.('a[href*="/in/"]')?.href),
    photo: photo(root?.querySelector?.("img")),
  });
  const find = () => {
    const posts = [
      ...document.querySelectorAll("main [data-urn],main [data-id]"),
    ].filter((el) =>
      [el.dataset.urn, el.dataset.id].includes(job.url.split("/").at(-2)),
    );
    return posts.length === 1 ? posts[0] : null;
  };
  const safe = () => {
    if (blocked() || loggedOut()) return "LinkedIn warning";
    if (location.origin + location.pathname !== job.url)
      return "Check LinkedIn";
    if (!matches(nav())) return "Account mismatch";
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
        matches(actor(el)) &&
        [
          ...el.querySelectorAll(
            ".comments-comment-item__main-content,.comments-comment-item__commentary,.comments-comment-entity__content,.update-components-text",
          ),
        ].some((t) => t.innerText.trim() === job.text),
    );
  // Read-only branch. Never open an editor or click through analytics.
  if (phase === "metrics") {
    const reply = ownComment();
    const read = (root, selector, label) => {
      const el = root?.querySelector(selector);
      if (!el || !el.getClientRects().length) return null;
      for (const text of [el.getAttribute("aria-label"), el.innerText]) {
        const match = text
          ?.trim()
          .match(/^(\d{1,3}(?:,\d{3})+|\d+)(?:\s+(.+))?$/);
        if (match && (!match[2] || label.test(match[2]))) {
          const n = Number(match[1].replaceAll(",", ""));
          if (Number.isSafeInteger(n)) return n;
        }
      }
      return null;
    };
    const counts = post.querySelector(".social-details-social-counts");
    const analytics = post.querySelector('a[href*="/analytics/post-summary/"]');
    const author = post.querySelector(
      ".update-components-actor,.feed-shared-actor",
    );
    const own = !!analytics && matches(actor(author));
    return {
      likes: read(
        counts,
        ".social-details-social-counts__reactions-count,button[aria-label$=' reactions'],button[aria-label$=' likes']",
        /^(likes?|reactions?)$/i,
      ),
      comments: read(
        counts,
        ".social-details-social-counts__comments button,button[aria-label$=' comments']",
        /^comments?$/i,
      ),
      replyLikes: read(
        reply,
        ".comments-comment-social-bar__reactions-count,.comments-comment-social-bar__reaction-count,button[aria-label$=' reactions']",
        /^(likes?|reactions?)$/i,
      ),
      replyComments: read(
        reply,
        ".comments-comment-social-bar__replies-count,.comments-comment-social-bar__reply-count,button[aria-label$=' replies']",
        /^(repl(y|ies)|comments?)$/i,
      ),
      own,
      views: own
        ? read(
            post,
            'a[href*="/analytics/post-summary/"] [data-test-id="view-count"],a[href*="/analytics/post-summary/"][aria-label$=" views"],.analytics-entry-point__views',
            /^views?$/i,
          )
        : null,
    };
  }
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
  const editorIdentity = actor(form);
  if (!matches(editorIdentity)) return "Account mismatch";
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
